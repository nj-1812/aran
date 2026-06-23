import os
from sqlalchemy import create_engine
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker

# Retrieve database connection parameters from environment variables
db_user = os.environ.get("SQL_USER")
db_pass = os.environ.get("SQL_PASSWORD")
db_name = os.environ.get("SQL_DB_NAME")
db_host = os.environ.get("SQL_HOST")

# Determine whether to connect via PostgreSQL or fallback to SQLite
if db_user and db_pass and db_name:
    if db_host and db_host.startswith("/"):
        # Unix domain socket (used by Cloud SQL Proxy running in Cloud Run)
        DATABASE_URL = f"postgresql+psycopg2://{db_user}:{db_pass}@/{db_name}?host={db_host}"
    else:
        # TCP/IP host (useful for local development or docker networking fallback)
        DATABASE_URL = f"postgresql+psycopg2://{db_user}:{db_pass}@{db_host or '127.0.0.1'}/{db_name}"
    print(f"[SQL] Initializing connection to PostgreSQL database '{db_name}' via host '{db_host}'")
    engine = create_engine(
        DATABASE_URL,
        pool_size=10,
        max_overflow=20,
        pool_timeout=30,
        pool_recycle=1800
    )
else:
    # SQLite local fallback
    DATABASE_URL = "sqlite:///./caresync_local.db"
    print("[SQL] No valid PostgreSQL credentials found in environment. Initializing connection to local SQLite database.")
    engine = create_engine(
        DATABASE_URL,
        connect_args={"check_same_thread": False}
    )

# Sesion manager
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()

def get_db():
    """
    Dependency helper to provide database sessions to FastAPI routes.
    """
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
