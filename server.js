require("dotenv").config();
const path = require("path");
const express = require("express");
const session = require("express-session");
const MySQLStoreFactory = require("express-mysql-session");
const mysql = require("mysql2/promise");
const bcrypt = require("bcryptjs");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");

const app = express();
const PORT = Number(process.env.PORT || 8765);
const pool = mysql.createPool({
  host: process.env.DB_HOST || "127.0.0.1",
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || "giftuser",
  password: process.env.DB_PASSWORD || "giftpass",
  database: process.env.DB_NAME || "giftshop",
  waitForConnections: true,
  connectionLimit: 10,
  charset: "utf8mb4"
});
const MySQLStore = MySQLStoreFactory(session);
const sessionStore = new MySQLStore({
  host: process.env.DB_HOST || "127.0.0.1",
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || "giftuser",
  password: process.env.DB_PASSWORD || "giftpass",
  database: process.env.DB_NAME || "giftshop",
  createDatabaseTable: true
});

app.disable("x-powered-by");
app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: "32kb" }));
app.use(express.urlencoded({ extended: false, limit: "32kb" }));
app.use(session({
  name: "playgift.sid",
  secret: process.env.SESSION_SECRET || "development-only-change-me",
  store: sessionStore,
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 7 * 24 * 60 * 60 * 1000 }
}));
app.use("/api", rateLimit({ windowMs: 15 * 60 * 1000, limit: 300, standardHeaders: true, legacyHeaders: false }));

const asyncRoute = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const clean = value => String(value ?? "").trim();
const publicUser = row => row && ({ id: row.id, name: row.name, email: row.email, phone: row.phone, city: row.city, theme_pref: row.theme_pref, created_at: row.created_at });
const requireAuth = (req, res, next) => req.session.userId ? next() : res.status(401).json({ error: "Требуется вход в аккаунт." });
const amountOptions = [500, 1000, 1500, 2500, 5000, 10000];

app.get("/api/health", asyncRoute(async (_req, res) => {
  await pool.query("SELECT 1");
  res.json({ ok: true, database: "connected", runtime: "node" });
}));

app.post("/api/auth/register", asyncRoute(async (req, res) => {
  const name = clean(req.body.name), email = clean(req.body.email).toLowerCase();
  const password = String(req.body.password || "");
  if (name.length < 2 || name.length > 120) return res.status(400).json({ error: "Укажите имя (от 2 до 120 символов)." });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: "Проверьте адрес электронной почты." });
  if (password.length < 8) return res.status(400).json({ error: "Пароль должен содержать минимум 8 символов." });
  const [existing] = await pool.execute("SELECT id FROM users WHERE email = ?", [email]);
  if (existing.length) return res.status(409).json({ error: "Аккаунт с такой почтой уже существует." });
  const hash = await bcrypt.hash(password, 12);
  const [result] = await pool.execute("INSERT INTO users (name,email,password_hash) VALUES (?,?,?)", [name,email,hash]);
  req.session.userId = result.insertId;
  const [[user]] = await pool.execute("SELECT id,name,email,phone,city,theme_pref,created_at FROM users WHERE id=?", [result.insertId]);
  res.status(201).json({ user });
}));

app.post("/api/auth/login", asyncRoute(async (req, res) => {
  const email = clean(req.body.email).toLowerCase(), password = String(req.body.password || "");
  const [[user]] = await pool.execute("SELECT * FROM users WHERE email=?", [email]);
  if (!user || !(await bcrypt.compare(password, user.password_hash))) return res.status(401).json({ error: "Неверная почта или пароль." });
  req.session.regenerate(err => {
    if (err) return res.status(500).json({ error: "Не удалось создать сессию." });
    req.session.userId = user.id;
    res.json({ user: publicUser(user) });
  });
}));
app.post("/api/auth/logout", (req,res) => req.session.destroy(() => { res.clearCookie("playgift.sid"); res.json({ ok:true }); }));
app.get("/api/auth/me", asyncRoute(async (req,res) => {
  if (!req.session.userId) return res.json({ user:null });
  const [[user]] = await pool.execute("SELECT id,name,email,phone,city,theme_pref,created_at FROM users WHERE id=?", [req.session.userId]);
  if (!user) { req.session.destroy(()=>{}); return res.json({ user:null }); }
  res.json({ user });
}));

app.get("/api/designs", asyncRoute(async (req,res) => {
  const params = [], where = ["is_active=1"];
  if (req.query.platform) { where.push("category=?"); params.push(clean(req.query.platform)); }
  if (req.query.q) { where.push("(title LIKE ? OR description LIKE ? OR category LIKE ?)"); const q = "%"+clean(req.query.q)+"%"; params.push(q,q,q); }
  const [rows] = await pool.execute("SELECT id,title,slug,description,image_path,category,price_base FROM designs WHERE "+where.join(" AND ")+" ORDER BY sort_order,id", params);
  res.json({ designs: rows });
}));
app.get("/api/designs/:id", asyncRoute(async (req,res) => {
  const [[design]] = await pool.execute("SELECT id,title,slug,description,image_path,category,price_base FROM designs WHERE id=? AND is_active=1", [req.params.id]);
  if (!design) return res.status(404).json({ error:"Дизайн не найден." });
  res.json({ design });
}));
app.get("/api/favorites", requireAuth, asyncRoute(async (req,res) => {
  const [rows] = await pool.execute("SELECT d.* FROM favorites f JOIN designs d ON d.id=f.design_id WHERE f.user_id=? ORDER BY f.created_at DESC", [req.session.userId]);
  res.json({ favorites: rows });
}));
app.post("/api/favorites/:designId/toggle", requireAuth, asyncRoute(async (req,res) => {
  const id = Number(req.params.designId);
  const [[design]] = await pool.execute("SELECT id FROM designs WHERE id=? AND is_active=1", [id]);
  if (!design) return res.status(404).json({ error:"Дизайн не найден." });
  const [found] = await pool.execute("SELECT 1 FROM favorites WHERE user_id=? AND design_id=?", [req.session.userId,id]);
  if (found.length) { await pool.execute("DELETE FROM favorites WHERE user_id=? AND design_id=?", [req.session.userId,id]); return res.json({ favorite:false }); }
  await pool.execute("INSERT IGNORE INTO favorites (user_id,design_id) VALUES (?,?)", [req.session.userId,id]);
  res.json({ favorite:true });
}));

app.post("/api/certificates", requireAuth, asyncRoute(async (req,res) => {
  const designId = Number(req.body.design_id), amount = Number(req.body.amount);
  const recipient = clean(req.body.recipient_name), occasion = clean(req.body.occasion);
  const delivery = req.body.delivery_method === "print" ? "print" : "email";
  const email = clean(req.body.recipient_email) || null, message = clean(req.body.message).slice(0,500);
  const accent = clean(req.body.accent_color) || "ps_blue";
  if (!amountOptions.includes(amount)) return res.status(400).json({ error:"Выберите допустимый номинал." });
  if (recipient.length < 2 || recipient.length > 120 || !occasion) return res.status(400).json({ error:"Заполните имя получателя и повод." });
  if (delivery === "email" && email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error:"Проверьте email получателя." });
  const [[design]] = await pool.execute("SELECT id FROM designs WHERE id=? AND is_active=1", [designId]);
  if (!design) return res.status(400).json({ error:"Выбранный дизайн недоступен." });
  const code = require("crypto").randomBytes(6).toString("hex").toUpperCase();
  const [result] = await pool.execute("INSERT INTO certificates (user_id,design_id,amount,recipient_name,recipient_email,occasion,message,accent_color,delivery_method,status,certificate_code) VALUES (?,?,?,?,?,?,?,?,?,'paid',?)",
    [req.session.userId,designId,amount,recipient,email,occasion,message,accent,delivery,code]);
  res.status(201).json({ id:result.insertId, certificate_code:code, status:"paid" });
}));
app.get("/api/certificates", requireAuth, asyncRoute(async (req,res) => {
  const [rows] = await pool.execute("SELECT c.*,d.title AS design_title,d.category,d.image_path FROM certificates c JOIN designs d ON d.id=c.design_id WHERE c.user_id=? ORDER BY c.created_at DESC", [req.session.userId]);
  res.json({ certificates:rows });
}));
app.get("/api/certificates/:code", asyncRoute(async (req,res) => {
  const [[row]] = await pool.execute("SELECT c.certificate_code,c.amount,c.recipient_name,c.occasion,c.message,c.accent_color,c.status,c.created_at,d.title AS design_title,d.category,d.image_path FROM certificates c JOIN designs d ON d.id=c.design_id WHERE c.certificate_code=?", [req.params.code]);
  if (!row) return res.status(404).json({ error:"Сертификат не найден." });
  res.json({ certificate:row });
}));

app.get("/api/profile", requireAuth, asyncRoute(async (req,res) => {
  const [[user]] = await pool.execute("SELECT id,name,email,phone,city,theme_pref,created_at FROM users WHERE id=?", [req.session.userId]);
  const [[stats]] = await pool.execute("SELECT COUNT(*) AS count,COALESCE(SUM(amount),0) AS total FROM certificates WHERE user_id=?", [req.session.userId]);
  res.json({ user, stats });
}));
app.patch("/api/profile", requireAuth, asyncRoute(async (req,res) => {
  const name=clean(req.body.name), phone=clean(req.body.phone), city=clean(req.body.city), theme=["light","dark","system"].includes(req.body.theme_pref)?req.body.theme_pref:"system";
  if(name.length<2 || name.length>120) return res.status(400).json({error:"Укажите корректное имя."});
  await pool.execute("UPDATE users SET name=?,phone=?,city=?,theme_pref=? WHERE id=?",[name,phone||null,city||null,theme,req.session.userId]);
  const [[user]]=await pool.execute("SELECT id,name,email,phone,city,theme_pref,created_at FROM users WHERE id=?",[req.session.userId]);
  res.json({user});
}));
app.post("/api/newsletter", asyncRoute(async (req,res) => {
  const email=clean(req.body.email).toLowerCase();
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({error:"Укажите корректный email."});
  await pool.execute("INSERT IGNORE INTO newsletter_subscribers(email) VALUES(?)",[email]);
  res.status(201).json({ok:true});
}));
app.post("/api/contact", asyncRoute(async (req,res) => {
  const name=clean(req.body.name), email=clean(req.body.email).toLowerCase(), subject=clean(req.body.subject), message=clean(req.body.message);
  if(name.length<2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || subject.length<2 || message.length<5) return res.status(400).json({error:"Заполните все поля корректно."});
  await pool.execute("INSERT INTO contact_messages(user_id,name,email,subject,message) VALUES(?,?,?,?,?)",[req.session.userId||null,name,email,subject,message]);
  res.status(201).json({ok:true});
}));
app.get("/api/stats", asyncRoute(async (_req,res) => {
  const [[designs]]=await pool.query("SELECT COUNT(*) AS count FROM designs WHERE is_active=1");
  const [[certificates]]=await pool.query("SELECT COUNT(*) AS count FROM certificates");
  const [[users]]=await pool.query("SELECT COUNT(*) AS count FROM users");
  res.json({designs:designs.count,certificates:certificates.count,users:users.count});
}));
app.get("/api/leaderboard", asyncRoute(async (_req,res) => {
  const [rows]=await pool.query("SELECT u.name,COUNT(c.id) AS gifts,COALESCE(SUM(c.amount),0) AS total FROM users u JOIN certificates c ON c.user_id=u.id GROUP BY u.id,u.name ORDER BY total DESC,gifts DESC LIMIT 10");
  res.json({rows});
}));
app.get("/api/wall", asyncRoute(async (_req,res) => {
  const [rows]=await pool.query("SELECT c.certificate_code,c.amount,c.occasion,c.created_at,c.accent_color,d.title AS design_title,d.image_path,d.category FROM certificates c JOIN designs d ON d.id=c.design_id WHERE c.status IN ('paid','sent','used') ORDER BY c.created_at DESC LIMIT 12");
  res.json({rows});
}));
app.get("/api/spin", asyncRoute(async (_req,res) => {
  const [rows]=await pool.query("SELECT id,title,category FROM designs WHERE is_active=1 ORDER BY RAND() LIMIT 1");
  const design=rows[0]; if(!design) return res.status(503).json({error:"Нет доступных дизайнов."});
  res.json({design,amount:amountOptions[Math.floor(Math.random()*amountOptions.length)]});
}));

// Static files: retain the existing CSS and image assets while replacing PHP pages.
app.use("/assets", express.static(path.join(__dirname,"assets"), { maxAge:"1h" }));
app.use(express.static(path.join(__dirname,"public")));
app.get("*", (_req,res) => res.sendFile(path.join(__dirname,"public","index.html")));

app.use((err,_req,res,_next) => {
  console.error(err);
  if (err.code === "ER_DUP_ENTRY") return res.status(409).json({error:"Такая запись уже существует."});
  res.status(500).json({error:process.env.NODE_ENV === "production" ? "Внутренняя ошибка сервера." : err.message});
});

async function start() {
  try {
    await pool.query("SELECT 1");
    console.log("MySQL connection: OK");
    app.listen(PORT,"127.0.0.1",()=>console.log(`PlayGift running at http://127.0.0.1:${PORT}`));
  } catch (error) {
    console.error("Не удалось подключиться к MySQL:",error.message);
    console.error("Проверьте MySQL, базу giftshop и настройки .env.");
    process.exit(1);
  }
}
start();