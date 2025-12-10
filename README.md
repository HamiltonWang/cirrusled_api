# CirrusLED Outage API

This project is a Nest.js application designed to ingest, process, and query controller outage events. It provides a scalable solution for aggregating continuous outage reports into distinct outage events.

## Features

- **Event Ingestion:** A REST API endpoint to receive raw outage events.
- **Scheduled Aggregation:** A background job that runs every minute to aggregate raw events into outage events based on a 60-minute grouping rule.
- **Event Querying:** A REST API endpoint to query aggregated outage events with filters for time range, controller ID, and event type.
- **Dockerized Environment:** The entire application and its PostgreSQL database are containerized for easy setup and deployment.

## Tech Stack

- **Framework:** Nest.js
- **Language:** TypeScript
- **Database:** PostgreSQL
- **ORM:** TypeORM
- **Scheduling:** `@nestjs/schedule`
- **Containerization:** Docker, Docker Compose

## Prerequisites

- Docker
- Docker Compose

## Getting Started

1.  **Clone the repository:**
    ```bash
    git clone <repository_url>
    cd cirrusled_api
    ```

2.  **Build and run the application:**
    ```bash
    docker-compose up --build
    ```
    This command will build the Docker image for the application, pull the PostgreSQL image, and start both containers. The API will be available at `http://localhost:3000`.

## API Documentation

### Ingest Raw Event

- **Endpoint:** `POST /outages`
- **Description:** Submits a raw outage event for processing.
- **Body:**
  ```json
  {
    "controller_id": "AOT1D-25090001",
    "event_type": "led_outage",
    "timestamp": 1756665796
  }
  ```
- **Success Response:** `201 Created` with the saved event object.

### Query Aggregated Outages

- **Endpoint:** `GET /outages`
- **Description:** Queries the aggregated outage events.
- **Query Parameters:**
  - `controller_id` (string, optional): Filter by controller ID.
  - `event_type` (enum, optional): Filter by event type (`panel_outage`, `temperature_outage`, `led_outage`).
  - `start_time` (number, optional): The start of the time range (Unix timestamp).
  - `end_time` (number, optional): The end of the time range (Unix timestamp).
- **Success Response:** `200 OK` with an array of outage event objects.

#### Sample Queries

- **Get all outages for a specific controller:**
  ```bash
  curl http://localhost:3000/outages?controller_id=AOT1D-25090001
  ```

- **Get all `led_outage` events:**
  ```bash
  curl http://localhost:3000/outages?event_type=led_outage
  ```

- **Get all outages within a specific time range:**
  ```bash
  curl "http://localhost:3000/outages?start_time=1756665000&end_time=1756666000"
  ```
  Note: The time range filter includes any outage that *overlaps* with the provided range.

- **Combined query:**
  ```bash
  curl "http://localhost:3000/outages?controller_id=AOT1D-25090001&event_type=led_outage&start_time=1756665000"
  ```

## Running Tests (Optional)

To run the unit tests, you can exec into the running container:
```bash
docker-compose exec api npm test
```