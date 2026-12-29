from abc import ABC, abstractmethod
from pathlib import Path


def normalize_storage_key(key: str) -> str:
    """Validates and normalizes object storage keys, rejecting directory traversal attempts."""
    raw_parts = [p for p in key.replace("\\", "/").split("/") if p]
    if not key or key.startswith("/") or any(p in ("..", ".") for p in raw_parts):
        raise ValueError(f"Invalid object storage key: {key}")
    return "/".join(raw_parts)


class ObjectStorage(ABC):
    """Cloud-portable object storage abstraction for audio and reusable notebook assets."""

    @abstractmethod
    def exists(self, key: str) -> bool:
        ...

    @abstractmethod
    def put_bytes(self, key: str, data: bytes, content_type: str = "application/octet-stream") -> str:
        ...

    @abstractmethod
    def get_bytes(self, key: str) -> bytes:
        ...

    @abstractmethod
    def public_url(self, key: str) -> str:
        ...


class LocalObjectStorage(ObjectStorage):
    """Local filesystem implementation of ObjectStorage for development & single-node use."""

    def __init__(self, root_dir: Path, public_base_url: str = "/storage"):
        self.root_dir = Path(root_dir).resolve()
        self.root_dir.mkdir(parents=True, exist_ok=True)
        self.public_base_url = public_base_url.rstrip("/")

    def _safe_path(self, key: str) -> Path:
        clean_key = normalize_storage_key(key)
        target = (self.root_dir / clean_key).resolve()
        root_norm = str(self.root_dir).removeprefix("\\\\?\\")
        target_norm = str(target).removeprefix("\\\\?\\")
        try:
            Path(target_norm).relative_to(Path(root_norm))
        except ValueError as exc:
            raise ValueError(f"Invalid object storage key: {key}") from exc
        return target

    def exists(self, key: str) -> bool:
        return self._safe_path(key).is_file()

    def put_bytes(self, key: str, data: bytes, content_type: str = "application/octet-stream") -> str:
        path = self._safe_path(key)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
        return self.public_url(key)

    def get_bytes(self, key: str) -> bytes:
        return self._safe_path(key).read_bytes()

    def public_url(self, key: str) -> str:
        clean_key = normalize_storage_key(key)
        return f"{self.public_base_url}/{clean_key}"


class GCSObjectStorage(ObjectStorage):
    """Google Cloud Storage adapter backed by an Always-Free Standard tier GCS bucket (<= 5 GB)."""

    def __init__(self, bucket_name: str, public_base_url: str = "/storage"):
        from google.cloud import storage

        self.bucket_name = bucket_name.strip()
        self.public_base_url = public_base_url.rstrip("/")
        self._client = storage.Client()
        self._bucket = self._client.bucket(self.bucket_name)

    def exists(self, key: str) -> bool:
        clean_key = normalize_storage_key(key)
        return bool(self._bucket.blob(clean_key).exists())

    def put_bytes(self, key: str, data: bytes, content_type: str = "application/octet-stream") -> str:
        clean_key = normalize_storage_key(key)
        blob = self._bucket.blob(clean_key)
        blob.upload_from_string(data, content_type=content_type)
        return self.public_url(clean_key)

    def get_bytes(self, key: str) -> bytes:
        clean_key = normalize_storage_key(key)
        blob = self._bucket.blob(clean_key)
        return blob.download_as_bytes()

    def public_url(self, key: str) -> str:
        clean_key = normalize_storage_key(key)
        return f"{self.public_base_url}/{clean_key}"
