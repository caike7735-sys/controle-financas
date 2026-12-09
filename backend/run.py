"""Inicia a API via HTTP.

Variáveis de ambiente opcionais:
  API_HOST   (padrão 127.0.0.1; use 0.0.0.0 para acesso pela rede local)
  API_PORT   (padrão 8000)
  API_RELOAD (padrão false; "true" recarrega ao editar o código)
"""
import os

import uvicorn

if __name__ == "__main__":
    host = os.getenv("API_HOST", "127.0.0.1")
    port = int(os.getenv("API_PORT", "8000"))
    reload = os.getenv("API_RELOAD", "false").lower() == "true"
    print(f"API disponível em http://{host}:{port}  (docs: http://{host}:{port}/docs)")
    uvicorn.run("app.main:app", host=host, port=port, reload=reload)
