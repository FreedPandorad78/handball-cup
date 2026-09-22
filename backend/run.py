import os

from app import create_app

app = create_app()

if __name__ == "__main__":
    # El puerto se lee del entorno (create_app ya cargó los .env). En macOS el
    # 5000 lo ocupa el receptor de AirPlay —responde 403 y parece que el backend
    # estuviera caído—, así que allí conviene PORT=5001.
    app.run(port=int(os.environ.get("PORT", 5000)))
