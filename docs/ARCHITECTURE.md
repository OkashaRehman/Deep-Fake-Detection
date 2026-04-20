# System Architecture

## Mermaid Diagram

```mermaid
graph TB
    subgraph client["🌐 Client Layer"]
        Browser["📱 Browser / React Frontend"]
    end
    
    subgraph api_layer["🔵 API Layer (Node.js)"]
        APIServer["REST API Server<br/>Port 4000"]
        Upload["POST /api/submit<br/>File Upload Handler"]
        Status["GET /api/status/:taskId<br/>Status Check"]
        Stats["GET /api/stats<br/>Queue Stats"]
        WebSocket["WebSocket<br/>Real-Time Updates"]
    end
    
    subgraph queue_layer["🔴 Queue & Cache Layer (Redis)"]
        Redis["Redis Container<br/>Port 6379"]
        Queue["BullMQ Queue<br/>image-tasks"]
        Results["Result Store<br/>result:{taskId}"]
        DLQ["Dead-Letter Queue<br/>image-tasks-failed"]
    end
    
    subgraph worker_layer["🟢 Worker Layer (Python)"]
        Worker1["Worker 1<br/>Celery Consumer"]
        Worker2["Worker 2<br/>Celery Consumer"]
        WorkerN["Worker N<br/>Celery Consumer"]
        Model["ONNX Model<br/>Deepfake Detector"]
    end
    
    subgraph monitoring["📊 Monitoring"]
        BullBoard["Bull Board<br/>Queue Monitor<br/>Port 4001"]
    end
    
    subgraph storage["💾 Storage"]
        Uploads["Uploads Volume<br/>/uploads"]
    end
    
    %% Client interactions
    Browser -->|1. Upload Image| Upload
    Browser -->|2. Poll Status| Status
    Browser -->|3. WebSocket Subscribe| WebSocket
    
    %% API Server flow
    Upload -->|Validate & Save| Uploads
    Upload -->|Create Task| Queue
    Queue -->|Emit Event| APIServer
    
    %% Queue interactions
    APIServer -->|Check Status| Queue
    Queue -->|Assign Job| Worker1
    Queue -->|Assign Job| Worker2
    Queue -->|Assign Job| WorkerN
    
    %% Worker processing
    Worker1 -->|Load Image| Uploads
    Worker1 -->|Run Inference| Model
    Worker2 -->|Load Image| Uploads
    Worker2 -->|Run Inference| Model
    WorkerN -->|Load Image| Uploads
    WorkerN -->|Run Inference| Model
    
    %% Results
    Model -->|REAL/FAKE + Confidence| Worker1
    Model -->|REAL/FAKE + Confidence| Worker2
    Model -->|REAL/FAKE + Confidence| WorkerN
    
    Worker1 -->|Store Result| Results
    Worker2 -->|Store Result| Results
    WorkerN -->|Store Result| Results
    
    Worker1 -->|Emit Completion Event| APIServer
    Worker2 -->|Emit Completion Event| APIServer
    WorkerN -->|Emit Completion Event| APIServer
    
    APIServer -->|Push to Browser| WebSocket
    WebSocket -->|Real-time Update| Browser
    
    %% Monitoring
    Queue -.->|Watch Queue State| BullBoard
    BullBoard -.->|Display Status| Browser
    
    %% Failed jobs
    Queue -->|Failed After 3 Retries| DLQ
    DLQ -.->|Alert| BullBoard
    
    classDef client fill:#87CEEB,stroke:#333,stroke-width:2px,color:#000
    classDef api fill:#4169E1,stroke:#333,stroke-width:2px,color:#fff
    classDef queue fill:#DC143C,stroke:#333,stroke-width:2px,color:#fff
    classDef worker fill:#32CD32,stroke:#333,stroke-width:2px,color:#fff
    classDef monitor fill:#FFD700,stroke:#333,stroke-width:2px,color:#000
    classDef storage fill:#A9A9A9,stroke:#333,stroke-width:2px,color:#fff
    
    class Browser client
    class APIServer,Upload,Status,Stats,WebSocket api
    class Redis,Queue,Results,DLQ queue
    class Worker1,Worker2,WorkerN,Model worker
    class BullBoard monitor
    class Uploads storage
```

## Data Flow

1. **Submit Image**
   - Browser uploads image to `POST /api/submit`
   - API validates file (JPEG/PNG, <10MB)
   - API saves to `/uploads` volume
   - API creates BullMQ task with unique taskId
   - Returns taskId to browser

2. **Queue Task**
   - Task sits in Redis queue `image-tasks` with status: QUEUED
   - Bull Board displays task in queue
   - Job includes: taskId, filename, filepath, submittedAt

3. **Worker Processing**
   - Celery worker picks up task from queue (status: ACTIVE)
   - Worker loads ONNX model (once at startup)
   - Worker reads image from `/uploads`
   - Model inference: classify as REAL or FAKE with confidence
   - Worker stores result in Redis: `result:{taskId}` with 1-hour TTL
   - Worker emits `task:completed` event

4. **Real-Time Update**
   - API receives completion event from queue
   - API retrieves result from Redis
   - API emits via Socket.io to browser on room: taskId
   - Browser receives update and displays result immediately

5. **Error Handling**
   - Corrupt/invalid image → Worker catch block logs error
   - BullMQ retries up to 3 times with exponential backoff
   - After 3 failures → Task moves to dead-letter queue
   - Worker stays alive, continues processing

6. **Fault Recovery**
   - If worker crashes during task (lock not renewed for 30 sec)
   - BullMQ stalledInterval (10sec) detects stalled job
   - Task automatically requeues (status: QUEUED again)
   - Another worker picks it up and completes it
   - Zero task loss

## Containerization (Docker Compose)

```
┌─────────────────────────────────────────────────────┐
│                Docker Compose Network                │
│                  (app-network bridge)                │
├─────────────────────────────────────────────────────┤
│                                                       │
│  ┌──────────────┐  ┌──────────────┐ ┌────────────┐  │
│  │   frontend   │  │   api        │ │  bull-board│  │
│  │  Port 3000   │  │  Port 4000   │ │ Port 4001  │  │
│  │ (nginx:alpine)│ │(node:20-alpine)│└────────────┘  │
│  └──────────────┘  └──────────────┘                  │
│                         ▲                             │
│                         │ (ioredis)                   │
│                         ▼                             │
│  ┌──────────────┐  ┌──────────────┐                  │
│  │   worker     │  │    redis     │                  │
│  │ (--scale 3)  │  │  Port 6379   │                  │
│  │(python:3.11) │  │(redis:7-alpine) with           │
│  │   NO PORT    │  │ persistence  │                  │
│  └──────────────┘  └──────────────┘                  │
│         ▲                                             │
│         └─ Shared: uploads-volume                    │
│                                                       │
└─────────────────────────────────────────────────────┘
```

## Key Components

### Redis (Queue + Cache)
- **DB 0**: BullMQ queue data (image-tasks, failed tasks)
- **DB 1**: Result cache (result:{taskId})
- Persistence enabled: `--appendonly yes`
- TTL on results: 1 hour

### API Server
- Express HTTP server
- BullMQ integration for queue monitoring
- Socket.io for WebSocket real-time updates
- Winston logger for debugging
- Multer for file uploads
- CORS enabled for frontend

### Python Worker
- Celery for task consumption
- ONNX Runtime for model inference
- Graceful shutdown on SIGTERM
- Error handling with automatic retries
- Logging to stdout for Docker visibility

### Frontend
- React + Vite for fast development
- Tailwind CSS for styling
- Socket.io client for real-time updates
- Axios for API calls
- Drag-and-drop file upload
- Live task dashboard

## Network Details

| Service | Host | Port | Internal URL | External URL |
|---------|------|------|--------------|--------------|
| Frontend | 0.0.0.0 | 3000 | http://frontend:3000 | http://localhost:3000 |
| API | 0.0.0.0 | 4000 | http://api:4000 | http://localhost:4000 |
| Bull Board | 0.0.0.0 | 4001 | http://bull-board:4001 | http://localhost:4001 |
| Redis | redis | 6379 | redis://redis:6379 | N/A (internal only) |
| Worker | N/A | N/A | N/A | N/A |

All services connect via `app-network` bridge network using service names for DNS resolution.

## Volumes

- **uploads-volume**: Shared between api and worker containers
  - API saves uploaded images here
  - Workers read images from here for inference
  - Persists across container restarts

## Environment Propagation

Each service receives environment variables from docker-compose.yml:
- REDIS_HOST=redis
- REDIS_PORT=6379
- API_URL=http://api:4000
- Specific vars also in .env file
