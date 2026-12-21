# Kanban

A small kanban board: Node/Express app + PostgreSQL, each in its own Docker container.

## Run
    cp .env.example .env     # DB credentials (not committed)
    docker compose up -d --build
    open http://localhost:3000

## Stop
    docker compose down      # keeps data (named volume `pgdata`)
    docker compose down -v   # also deletes the data

## Useful
    docker compose logs -f app
    docker compose exec db psql -U kanban -c "select * from cards"

## Layout
- `docker-compose.yml` – the two services and the volume
- `Dockerfile` – builds the app image
- `src/server.js` – REST API (`/api/board`, `/api/cards`, `/api/cards/:id/move`)
- `src/schema.sql` – tables, applied on startup
- `src/public/` – frontend (drag-and-drop, double-click a title to edit)
