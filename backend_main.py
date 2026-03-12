import asyncio
import json
from typing import List, Set

import websockets
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from starlette.websockets import WebSocketState

BINANCE_WS_URL = "wss://stream.binance.com:9443/ws/btcusdt@trade"

class ConnectionManager:
    def __init__(self) -> None:
        self.clients: Set[WebSocket] = set()
        self._binance_task: asyncio.Task | None = None
        self._lock = asyncio.Lock()

    async def connect(self, websocket: WebSocket) -> None:
        await websocket.accept()
        self.clients.add(websocket)
        async with self._lock:
            if self._binance_task is None or self._binance_task.done():
                self._binance_task = asyncio.create_task(self._binance_consumer())

    def disconnect(self, websocket: WebSocket) -> None:
        self.clients.discard(websocket)

    async def _binance_consumer(self) -> None:
        while self.clients:
            try:
                async with websockets.connect(BINANCE_WS_URL) as binance_ws:
                    async for message in binance_ws:
                        data = json.loads(message)
                        payload = {
                            "event_time": data.get("E"),
                            "price": float(data.get("p", 0.0)),
                            "quantity": float(data.get("q", 0.0)),
                        }
                        
                        for client in list(self.clients):
                            if client.application_state == WebSocketState.CONNECTED:
                                try:
                                    await client.send_json(payload)
                                except Exception:
                                    self.disconnect(client)
                        if not self.clients:
                            break
            except Exception:
                if not self.clients:
                    break
                await asyncio.sleep(2)

app = FastAPI(title="BTC Real-Time Backend")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

manager = ConnectionManager()

@app.get("/health")
async def health():
    return {"status": "ok"}

@app.websocket("/ws/btc")
async def websocket_endpoint(websocket: WebSocket):
    await manager.connect(websocket)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        manager.disconnect(websocket)
    except Exception:
        manager.disconnect(websocket)
