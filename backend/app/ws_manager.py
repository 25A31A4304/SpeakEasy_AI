from typing import Dict, List
from fastapi import WebSocket


class ConnectionManager:
    def __init__(self):
        self.active_connections: Dict[str, List[WebSocket]] = {}

    async def connect(self, user_id: str, websocket: WebSocket):
        await websocket.accept()
        if user_id not in self.active_connections:
            self.active_connections[user_id] = []
        self.active_connections[user_id].append(websocket)

    def disconnect(self, user_id: str, websocket: WebSocket):
        conns = self.active_connections.get(user_id, [])
        if websocket in conns:
            conns.remove(websocket)
        if not conns and user_id in self.active_connections:
            del self.active_connections[user_id]

    def is_online(self, user_id: str) -> bool:
        return bool(self.active_connections.get(user_id))

    async def send_to_user(self, user_id: str, payload: dict) -> bool:
        conns = list(self.active_connections.get(user_id, []))
        delivered = False
        for ws in conns:
            try:
                await ws.send_json(payload)
                delivered = True
            except Exception:
                self.disconnect(user_id, ws)
        return delivered

    async def broadcast(self, payload: dict):
        for uid in list(self.active_connections.keys()):
            await self.send_to_user(uid, payload)


manager = ConnectionManager()
