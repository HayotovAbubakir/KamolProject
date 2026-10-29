PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  login TEXT UNIQUE NOT NULL,
  email TEXT,
  region TEXT,
  country TEXT,
  first_name TEXT,
  last_name TEXT,
  phone TEXT,
  phone_verified_at TEXT,
  password_hash TEXT,
  provider TEXT NOT NULL DEFAULT 'local',
  role TEXT NOT NULL DEFAULT 'user',
  picture TEXT,
  google_id TEXT UNIQUE,
  created_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email ON users(email);

CREATE TABLE IF NOT EXISTS registration_pending (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  login TEXT NOT NULL UNIQUE,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  country TEXT NOT NULL DEFAULT 'UZ',
  password_hash TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS auth_sms_codes (
  phone TEXT NOT NULL,
  purpose TEXT NOT NULL,
  user_id TEXT,
  code_hash TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (phone, purpose)
);

CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  project_code TEXT UNIQUE,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  accent TEXT,
  tone TEXT,
  style TEXT,
  price REAL NOT NULL,
  area_sqm REAL NOT NULL,
  bedrooms INTEGER DEFAULT 0,
  bathrooms INTEGER DEFAULT 0,
  stories INTEGER DEFAULT 1,
  width_m REAL DEFAULT 0,
  depth_m REAL DEFAULT 0,
  garage_cars INTEGER DEFAULT 0,
  floor_details TEXT,
  request_id TEXT,
  cover_image_key TEXT,
  is_custom INTEGER NOT NULL DEFAULT 1,
  owner_id TEXT REFERENCES users(id),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS project_translations (
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  locale TEXT NOT NULL,
  tagline TEXT,
  description TEXT,
  PRIMARY KEY (project_id, locale)
);

CREATE TABLE IF NOT EXISTS project_files (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  r2_key TEXT NOT NULL,
  file_name TEXT,
  mime TEXT,
  size INTEGER,
  show_before_purchase INTEGER,
  sort_order INTEGER,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS project_social (
  project_id TEXT PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE,
  initial_likes INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS project_likes (
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY (project_id, user_id)
);

CREATE TABLE IF NOT EXISTS social_highlights (
  id TEXT PRIMARY KEY,
  scope TEXT NOT NULL CHECK (scope IN ('brand', 'project')),
  project_id TEXT REFERENCES projects(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  cover_media_id TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS social_media (
  id TEXT PRIMARY KEY,
  scope TEXT NOT NULL CHECK (scope IN ('brand', 'project')),
  project_id TEXT REFERENCES projects(id) ON DELETE CASCADE,
  highlight_id TEXT REFERENCES social_highlights(id) ON DELETE CASCADE,
  content_type TEXT NOT NULL CHECK (content_type IN ('story', 'highlight')),
  r2_key TEXT NOT NULL,
  file_name TEXT NOT NULL,
  mime TEXT NOT NULL,
  caption TEXT,
  show_on_home INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  expires_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_social_media_scope ON social_media(scope, project_id, created_at);
CREATE INDEX IF NOT EXISTS idx_social_highlights_scope ON social_highlights(scope, project_id, created_at);

CREATE TABLE IF NOT EXISTS social_media_likes (
  media_id TEXT NOT NULL REFERENCES social_media(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY (media_id, user_id)
);

CREATE TABLE IF NOT EXISTS social_comments (
  id TEXT PRIMARY KEY,
  media_id TEXT NOT NULL REFERENCES social_media(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  text TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_social_comments_media ON social_comments(media_id, created_at);

CREATE TABLE IF NOT EXISTS saved_projects (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, project_id)
);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT,
  body TEXT,
  read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT,
  status TEXT NOT NULL,
  total REAL NOT NULL,
  payload TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS manual_payment_requests (
  order_id TEXT PRIMARY KEY REFERENCES orders(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  telegram_chat_id TEXT,
  status TEXT NOT NULL,
  receipt_file_id TEXT,
  receipt_kind TEXT,
  owner_notified_at TEXT,
  created_at TEXT NOT NULL,
  submitted_at TEXT,
  reviewed_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_manual_payment_chat
  ON manual_payment_requests(telegram_chat_id, status);

CREATE TABLE IF NOT EXISTS order_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  item_id TEXT,
  name TEXT,
  price REAL,
  quantity INTEGER,
  tone TEXT,
  meta TEXT
);

CREATE TABLE IF NOT EXISTS cart_items (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL,
  name TEXT,
  price REAL,
  quantity INTEGER,
  tone TEXT,
  meta TEXT,
  PRIMARY KEY (user_id, item_id)
);

CREATE TABLE IF NOT EXISTS contact_messages (
  id TEXT PRIMARY KEY,
  name TEXT,
  email TEXT,
  phone TEXT,
  message TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS purchases (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  UNIQUE (user_id, project_id)
);

CREATE INDEX IF NOT EXISTS idx_purchases_user ON purchases(user_id);
CREATE INDEX IF NOT EXISTS idx_purchases_project ON purchases(project_id);

CREATE TABLE IF NOT EXISTS chat_messages (
  id TEXT PRIMARY KEY,
  thread_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  from_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  from_role TEXT NOT NULL,
  from_name TEXT,
  text TEXT NOT NULL,
  read INTEGER NOT NULL DEFAULT 0,
  edited_at TEXT,
  deleted_at TEXT,
  attachment_key TEXT,
  attachment_name TEXT,
  attachment_mime TEXT,
  attachment_size INTEGER,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id);
CREATE INDEX IF NOT EXISTS idx_chat_thread ON chat_messages(thread_user_id);
CREATE TABLE IF NOT EXISTS chat_reactions (
  message_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  emoji TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (message_id, user_id, emoji)
);
CREATE TABLE IF NOT EXISTS file_uploads (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  r2_key TEXT NOT NULL,
  r2_upload_id TEXT NOT NULL,
  file_name TEXT,
  mime TEXT,
  size INTEGER,
  show_before_purchase INTEGER,
  social_scope TEXT,
  social_project_id TEXT,
  social_type TEXT,
  social_title TEXT,
  social_caption TEXT,
  social_show_on_home INTEGER NOT NULL DEFAULT 0,
  social_is_cover INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_project_files_project ON project_files(project_id);
