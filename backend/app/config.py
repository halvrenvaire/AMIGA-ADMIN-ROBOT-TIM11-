from pathlib import Path

from pydantic import field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[1]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=BACKEND_DIR / ".env", extra="ignore")

    database_url: str
    # Wajib diisi di .env (minimal 32 karakter acak): kunci ini menandatangani token login
    jwt_secret: str = ""
    jwt_expire_minutes: int = 480

    storage_backend: str = "local"  # "local" atau "s3" (memakai AWS_BUCKET)
    local_storage_dir: str = "../storage"  # relatif terhadap folder backend/

    aws_access_key: str = ""
    aws_secret_access_key: str = ""
    aws_bucket: str = ""
    aws_region: str = "ap-southeast-1"
    # Penyimpanan S3-compatible selain AWS (MinIO, Cloudflare R2, Wasabi, dll.). Kosong = Amazon S3.
    s3_endpoint_url: str = ""

    # Penyedia AI (Tahap 25): "openai" (bawaan) atau "bedrock" (alternatif, server AWS). Model bawaan per penyedia
    # ada di app/services/ai_models.py; semua bisa diganti lewat .env tanpa ubah kode.
    ai_provider: str = "openai"
    openai_api_key: str = ""
    # Kosong = https://api.openai.com/v1. Isi untuk Azure OpenAI, gateway/proxy kantor, atau server kompatibel OpenAI
    openai_base_url: str = ""
    # none = cepat dan hemat (setara Nova Lite); low/medium/high = lebih teliti, lebih lambat dan mahal.
    # Kosong = parameter tidak dikirim (untuk model/server yang tidak mengenalnya)
    openai_reasoning_effort: str = "none"
    openai_timeout_seconds: float = 120
    openai_max_retries: int = 5
    # Kosong = memakai LLM_MODEL. Model pembaca PDF/foto invoice (harus menerima gambar)
    extraction_model_id: str = ""
    extraction_max_tokens: int = 4096
    # Model cadangan pembaca invoice: dipakai bila model utama gagal dipanggil (mis. nama model salah, model
    # dihentikan penyedia, gangguan). Kosong = tanpa cadangan; unggahan jatuh ke isi manual seperti biasa.
    ai_fallback_model: str = ""
    # false = AI tidak membaca invoice: setiap unggahan langsung menjadi draf kosong yang diisi PIC secara
    # manual (mis. saat kunci AWS dicabut). Bila AI menyala tetapi gagal, dokumen juga jatuh ke isi manual.
    ai_extraction_enabled: bool = True

    # Tidak ada batas halaman per file (feedback owner 20 Okt 2026): satu berkas bisa berisi invoice, Faktur Pajak,
    # dan timesheet. AI hanya membaca N halaman pertama (data invoice dan Faktur Pajak); semua halaman tetap
    # dilampirkan di voucher. Juga menjaga batas ukuran dokumen Amazon Bedrock (±4,5 MB).
    ai_max_pages: int = 5
    # Tahap 15: satu PDF bisa berisi beberapa invoice. AI memindai halaman per `ai_max_pages` halaman sampai batas ini
    # per file untuk mencari setiap invoice/struk; halaman sesudahnya tetap dilampirkan tetapi tidak dipindai.
    ai_max_scan_pages: int = 40
    # Batas jumlah invoice/bukti dalam satu voucher (dihitung per invoice yang terdeteksi, bukan per file)
    max_invoices_per_voucher: int = 30
    # Berkas gabungan (beberapa invoice dalam satu PDF): AI memeriksa tiap halaman
    # untuk menemukan halaman depan invoice, lalu berkas dipecah per invoice (tab, baris voucher, dan pajak sendiri).
    ai_split_enabled: bool = True
    ai_split_auto: bool = False  # false (bawaan) = hemat token saat unggah; PIC menekan tombol "Pisahkan otomatis" pada draf
    ai_split_min_pages: int = 2
    ai_split_max_pages: int = 40  # berkas lebih panjang tidak diperiksa (hemat token)
    ai_split_max_invoices: int = 30  # batas maksimal invoice terdeteksi
    ai_split_workers: int = 4  # pekerja paralel pemeriksaan halaman AI
    # Estimasi biaya AI di Dasbor (System Admin & Service Lead): harga per 1.000 token model pembaca invoice (USD)
    # dan kurs. Kosong = harga publik model dari tabel di app/services/ai_models.py; isi bila tagihan berbeda
    # atau model belum ada di tabel.
    ai_price_input_per_1k_usd: float | None = None
    ai_price_output_per_1k_usd: float | None = None
    usd_to_idr: float = 16500
    max_upload_mb: int = 10  # per file
    max_upload_files: int = 10  # file invoice per voucher
    max_reimburse_files: int = 20  # bukti per Voucher Pengeluaran Reimburse (bon tol, parkir, dll.)

    # Dashboard antrean: reviewer dengan dokumen READY_FOR_REVIEW lebih dari ini ditandai
    # "beban berlebih" (batas resmi masih pertanyaan terbuka PRD); tenggat "dekat" = <= N hari
    reviewer_overload_threshold: int = 5
    due_soon_days: int = 2

    # Format nomor voucher (masih menunggu tim Keuangan AMIGA)
    voucher_prefix: str = "VCH"

    # Model AI. Kosong = bawaan penyedia (ai_models.DEFAULTS): openai gpt-6-luna + text-embedding-3-small,
    # bedrock Nova Lite + Titan Embeddings V2.
    llm_model: str = ""
    embed_model: str = ""
    # Hanya Bedrock: Nova di ap-southeast-1; Titan Embeddings hanya bisa dipanggil di us-east-1.
    llm_region: str = "ap-southeast-1"
    embed_region: str = "us-east-1"
    # Panjang vektor embedding. Mengganti model/dimensi aman: indeks SOP dibangun ulang otomatis saat server menyala.
    embed_dimension: int = 1024

    rag_docs_dir: Path = BACKEND_DIR.parent / "docs"
    rag_index_dir: Path = BACKEND_DIR / "data" / "faiss_index"
    rag_top_k: int = 8
    rag_history_turns: int = 3  # 3 pasang tanya-jawab terakhir = 6 pesan
    rag_max_answer_tokens: int = 1024
    reindex_api_key: str = ""

    # Memori tanya-jawab /ask-agent
    # Diukur dengan Titan Embed v2: pertanyaan berbeda maksud mencapai ~0,36, parafrase
    # dengan kata mirip ~0,80. Batas 0,70 menolak semua yang berbeda maksud.
    qa_memory_min_score: float = 0.70
    qa_memory_top_k: int = 3

    # Alamat frontend yang boleh memanggil API dari browser (CORS), dipisah koma.
    # Produksi: alamat Vercel, mis. https://amiga-robot-admin.vercel.app
    cors_origins: str = "http://localhost:5173"

    # Bot Telegram (backend/bot/telegram_bot.py)
    telegram_bot_token: str = ""
    telegram_bot_username: str = "amiga_ro_bot"
    # Alamat API yang dipanggil bot atas nama pengguna yang terhubung
    bot_api_base_url: str = "http://127.0.0.1:8000"
    # Alamat dashboard untuk tautan di pesan bot
    frontend_url: str = "http://localhost:5173"
    telegram_link_code_minutes: int = 10

    @field_validator("ai_price_input_per_1k_usd", "ai_price_output_per_1k_usd", mode="before")
    @classmethod
    def _empty_price_is_none(cls, value):
        # Baris kosong di .env (AI_PRICE_INPUT_PER_1K_USD=) = pakai harga dari tabel
        return None if isinstance(value, str) and not value.strip() else value

    @model_validator(mode="after")
    def _ai_defaults(self):
        # Diimpor di sini: ai_models tidak bergantung pada settings, jadi tidak ada impor melingkar
        from app.services.ai_models import DEFAULTS, check_model_names
        self.ai_provider = (self.ai_provider or "openai").strip().lower()
        if self.ai_provider not in DEFAULTS:
            raise ValueError(f"AI_PROVIDER={self.ai_provider!r} tidak dikenal. Pilih salah satu: {', '.join(DEFAULTS)}")
        defaults = DEFAULTS[self.ai_provider]
        self.llm_model = self.llm_model.strip() or defaults["llm_model"]
        self.embed_model = self.embed_model.strip() or defaults["embed_model"]
        self.extraction_model_id = self.extraction_model_id.strip()
        self.ai_fallback_model = self.ai_fallback_model.strip()
        check_model_names(self.ai_provider, {
            "LLM_MODEL": self.llm_model, "EXTRACTION_MODEL_ID": self.extraction_model_id,
            "EMBED_MODEL": self.embed_model, "AI_FALLBACK_MODEL": self.ai_fallback_model,
        })
        return self

    @property
    def reader_model(self) -> str:
        """Model yang membaca PDF/foto invoice."""
        return self.extraction_model_id or self.llm_model

    @field_validator("jwt_secret")
    @classmethod
    def _strong_jwt_secret(cls, value: str) -> str:
        # Server menolak menyala dengan kunci lemah: siapa pun yang tahu kuncinya bisa memalsukan login
        if len(value) < 32 or value in WEAK_JWT_SECRETS:
            raise ValueError("JWT_SECRET di .env wajib diisi minimal 32 karakter acak, mis. hasil "
                             "`python3 -c \"import secrets; print(secrets.token_urlsafe(48))\"`")
        return value


WEAK_JWT_SECRETS = {"dev-secret-ganti", "ganti-dengan-string-acak-panjang"}

settings = Settings()
