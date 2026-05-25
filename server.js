const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');
const {
    Driver,
    TokenAuthService,
    IamAuthService,
    getSACredentialsFromJson,
    TypedData,
    Types,
    TypedValues,
} = require('ydb-sdk');
require('dotenv').config();

const app = express();
app.use(cors());
app.use(express.json());
// Express 5 / пустое тело: без этого req.body может быть undefined → падение на req.body.userId
app.use((req, _res, next) => {
    if (req.body == null || typeof req.body !== 'object') {
        req.body = {};
    }
    next();
});

const DEFAULT_USER_ID = (
    process.env.DEFAULT_USER_ID || 'demo-user'
).trim();

/** Совпадает с js/user-id.js: кавычки в значении user_id в YDB/консоли */
function normalizeUserId(raw) {
    if (raw == null) {
        return '';
    }
    let s = String(raw).trim();
    if (s.length >= 2) {
        const q = s[0];
        if ((q === '"' || q === "'") && s[s.length - 1] === q) {
            s = s.slice(1, -1).trim();
        }
    }
    return s;
}

/** Express может отдать массив, если в query дублируется ключ */
function firstQueryValue(v) {
    if (v == null) {
        return undefined;
    }
    return Array.isArray(v) ? v[0] : v;
}

/** Страховка: в ответ попадают только строки выбранного пользователя */
function rowsMatchingUser(mappedRows, expectedUserId) {
    const want = normalizeUserId(expectedUserId);
    return mappedRows.filter(
        (row) => normalizeUserId(row.userId) === want
    );
}

let driver = null;

/**
 * YDB: либо IAM-токен (YDB_TOKEN), либо авторизованный ключ СА в формате JSON
 * (файл YDB_SERVICE_ACCOUNT_KEY_FILE_CREDENTIALS или строка YDB_SERVICE_ACCOUNT_KEY_JSON).
 * Отдельный «API-ключ» СА без поля private_key в JSON с YDB через этот SDK не подключается —
 * в консоли создайте «Создать авторизованный ключ» и скачайте JSON.
 */
/** Путь из .env: убираем пробелы и внешние кавычки (частая ошибка в .env) */
function normalizeEnvFilePath(raw) {
    if (raw == null) {
        return '';
    }
    let s = String(raw).trim();
    if (s.length >= 2) {
        const q = s[0];
        if ((q === '"' || q === "'") && s[s.length - 1] === q) {
            s = s.slice(1, -1).trim();
        }
    }
    return s;
}

function buildYdbAuthService() {
    const keyFile = normalizeEnvFilePath(
        process.env.YDB_SERVICE_ACCOUNT_KEY_FILE_CREDENTIALS
    );
    if (keyFile !== '') {
        const resolved = path.isAbsolute(keyFile)
            ? keyFile
            : path.resolve(process.cwd(), keyFile);
        if (!fs.existsSync(resolved)) {
            throw new Error(
                `YDB: файл ключа сервисного аккаунта не найден: ${resolved} ` +
                    '(проверьте YDB_SERVICE_ACCOUNT_KEY_FILE_CREDENTIALS; в Docker обычно /app/sa-key.json и ключ монтируют в контейнер)'
            );
        }
        return new IamAuthService(getSACredentialsFromJson(resolved));
    }
    const keyJson = process.env.YDB_SERVICE_ACCOUNT_KEY_JSON;
    if (keyJson != null && String(keyJson).trim() !== '') {
        let payload;
        try {
            payload = JSON.parse(String(keyJson).trim());
        } catch {
            throw new Error(
                'YDB_SERVICE_ACCOUNT_KEY_JSON: невалидный JSON (нужен файл авторизованного ключа СА)'
            );
        }
        return new IamAuthService({
            iamEndpoint: process.env.IAM_ENDPOINT || 'iam.api.cloud.yandex.net:443',
            serviceAccountId: payload.service_account_id,
            accessKeyId: payload.id,
            privateKey: payload.private_key,
        });
    }
    const token = process.env.YDB_TOKEN;
    if (token != null && String(token).trim() !== '') {
        return new TokenAuthService(String(token).trim());
    }
    throw new Error(
        'YDB: задайте YDB_SERVICE_ACCOUNT_KEY_FILE_CREDENTIALS, YDB_SERVICE_ACCOUNT_KEY_JSON или YDB_TOKEN'
    );
}

async function connectYDB() {
    driver = new Driver({
        endpoint: process.env.YDB_ENDPOINT,
        database: process.env.YDB_DATABASE,
        authService: buildYdbAuthService(),
    });
    await driver.ready();
    console.log('✅ Connected to YDB');
}

/** ISO date string YYYY-MM-DD → Date (UTC midnight for that calendar day) */
function parseIsoDateAsUtc(iso) {
    const [y, m, d] = String(iso)
        .trim()
        .split('-')
        .map((x) => Number(x));
    if (!y || !m || !d) {
        throw new Error('invalid dueDate, expected YYYY-MM-DD');
    }
    return new Date(Date.UTC(y, m - 1, d));
}

function formatDueDateValue(v) {
    if (v instanceof Date) {
        return v.toISOString().slice(0, 10);
    }
    if (v != null && String(v).length >= 10) {
        return String(v).slice(0, 10);
    }
    return '';
}

function rowsFromResultSet(resultSet) {
    if (!resultSet || !resultSet.columns) {
        return [];
    }
    const rows = TypedData.createNativeObjects(resultSet);
    return rows.map((r) => {
        const uid = r.userId != null ? r.userId : r.user_id;
        return {
            userId: uid != null ? String(uid) : '',
            id: r.id != null ? String(r.id) : '',
            title: r.title != null ? String(r.title) : '',
            completed: Boolean(r.completed),
            dueDate: formatDueDateValue(
                r.dueDate != null ? r.dueDate : r.due_date
            ),
        };
    });
}

function rowsFromLoginResultSet(resultSet) {
    if (!resultSet || !resultSet.columns) {
        return [];
    }
    const rows = TypedData.createNativeObjects(resultSet);
    return rows.map((r) => {
        return {
            id: r.id != null ? String(r.id) : '',
            user_id: r.user_id != null ? String(r.user_id) : '',
            password: r.password != null ? String(r.password) : '',
            time: r.time != null ? new Date(r.time) : new Date(),
        };
    });
}

async function runQuery(yql, params = {}) {
    return driver.tableClient.withSession((session) =>
        session.executeQuery(yql, params)
    );
}

app.get('/api/tasks', async (req, res) => {
    const userId =
        normalizeUserId(firstQueryValue(req.query.userId)) ||
        normalizeUserId(DEFAULT_USER_ID) ||
        'demo-user';
    const dueRaw = req.query.dueDate;
    const completed = false;
    try {
        let resultSets;
        if (dueRaw != null && String(dueRaw).trim() !== '') {
            const dueDate = parseIsoDateAsUtc(dueRaw);
            const { resultSets: rs } = await runQuery(
                `
                DECLARE $user_id AS Utf8;
                DECLARE $due_date AS Date;
                DECLARE $completed AS Bool;
                SELECT user_id AS user_id, id AS id, title AS title,
                       completed AS completed, due_date AS due_date
                FROM tasks
                WHERE user_id = $user_id AND due_date = $due_date
                AND completed = $completed
                ORDER BY id
            `,
                {
                    $user_id: TypedValues.fromNative(Types.UTF8, userId),
                    $due_date: TypedValues.fromNative(Types.DATE, dueDate),
                    $completed: TypedValues.fromNative(Types.BOOL, completed),
                }
            );
            resultSets = rs;
        } else {
            const { resultSets: rs } = await runQuery(
                `
                DECLARE $user_id AS Utf8;
                DECLARE $completed AS Bool;
                SELECT user_id AS user_id, id AS id, title AS title,
                       completed AS completed, due_date AS due_date
                FROM tasks
                WHERE user_id = $user_id
                AND completed = $completed
                ORDER BY due_date DESC, id
            `,
                {
                    $user_id: TypedValues.fromNative(Types.UTF8, userId),
                    $completed: TypedValues.fromNative(Types.BOOL, completed),
                }
            );
            resultSets = rs;
        }
        const mapped = rowsFromResultSet(resultSets[0]);
        res.json(rowsMatchingUser(mapped, userId));
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: err.message || String(err) });
    }
});

app.post('/api/tasks', async (req, res) => {
    const title =
        typeof req.body.title === 'string' ? req.body.title.trim() : '';
    if (!title) {
        return res.status(400).json({ error: 'title is required' });
    }
    const userId =
        normalizeUserId(req.body.userId) ||
        normalizeUserId(req.body.user_id) ||
        normalizeUserId(DEFAULT_USER_ID) ||
        'demo-user';
    let dueDate;
    try {
        dueDate = parseIsoDateAsUtc(
            req.body.dueDate || req.body.due_date || todayIsoUtc()
        );
    } catch (e) {
        return res.status(400).json({ error: 'dueDate must be YYYY-MM-DD' });
    }
    const id =
        req.body.id != null && String(req.body.id).trim()
            ? String(req.body.id).trim()
            : `task-${Date.now()}`;
    try {
        await runQuery(
            `
            DECLARE $user_id AS Utf8;
            DECLARE $id AS Utf8;
            DECLARE $title AS Utf8;
            DECLARE $completed AS Bool;
            DECLARE $due_date AS Date;
            UPSERT INTO tasks (user_id, id, title, completed, due_date)
            VALUES ($user_id, $id, $title, $completed, $due_date);
        `,
            {
                $user_id: TypedValues.fromNative(Types.UTF8, userId),
                $id: TypedValues.fromNative(Types.UTF8, id),
                $title: TypedValues.fromNative(Types.UTF8, title),
                $completed: TypedValues.fromNative(
                    Types.BOOL,
                    Boolean(req.body.completed)
                ),
                $due_date: TypedValues.fromNative(Types.DATE, dueDate),
            }
        );
        res.json({ success: true, id, userId, dueDate: dueDate.toISOString().slice(0, 10) });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: err.message || String(err) });
    }
});

app.post('/api/satisfaction', async (req, res) => {
    const body = req.body;
    const userId =
        normalizeUserId(body.userId) ||
        normalizeUserId(body.user_id) ||
        normalizeUserId(DEFAULT_USER_ID) ||
        'demo-user';
    const dateRaw =
        body.dateSatisfaction || '';
    let dateSatisfaction;
    try {
        dateSatisfaction = parseIsoDateAsUtc(
            String(dateRaw).trim() 
        );
    } catch (e) {
        return res.status(400).json({ error: 'date must be YYYY-MM-DD' });
    }
    const satisfaction = Math.round(Number(body.satisfaction));
    if (!Number.isFinite(satisfaction)) {
        return res.status(400).json({ error: 'satisfaction must be a number' });
    }
    try {
        await runQuery(
            `
            DECLARE $user_id AS Utf8;
            DECLARE $date AS Date;
            DECLARE $level AS Int8;
            DECLARE $id AS Utf8;
            UPSERT INTO satisfaction (id, user_id, date, level)
            VALUES ($id, $user_id, $date, $level);
        `,
            {
                $id: TypedValues.fromNative(Types.UTF8, Date.now().toString()),
                $user_id: TypedValues.fromNative(Types.UTF8, userId),
                $date: TypedValues.fromNative(Types.DATE, dateSatisfaction),
                $level: TypedValues.fromNative(Types.INT8, satisfaction),
            }
        );
        res.json({ success: true, userId, dateSatisfaction: dateSatisfaction.toISOString().slice(0, 10), satisfaction });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: err.message || String(err) });
    }
});

function todayIsoUtc() {
    const n = new Date();
    const y = n.getUTCFullYear();
    const m = String(n.getUTCMonth() + 1).padStart(2, '0');
    const d = String(n.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

app.post('/api/progress', async (req, res) => {
    const items = Array.isArray(req.body)
        ? req.body
        : Array.isArray(req.body?.items)
          ? req.body.items
          : null;
    if (!items || items.length === 0) {
        return res.status(400).json({
            error:
                'expected non-empty JSON array of { title, type, progress } (optional task_id)',
        });
    }
    const normalized = [];
    for (let i = 0; i < items.length; i++) {
        const row = items[i];
        if (!row || typeof row !== 'object' || Array.isArray(row)) {
            return res
                .status(400)
                .json({ error: `invalid item at index ${i}` });
        }
        const title =
            typeof row.title === 'string' ? row.title.trim() : '';
        const taskType =
            typeof row.type === 'string' ? row.type.trim() : '';
        const userId =
            normalizeUserId(row.userId) ||
            normalizeUserId(DEFAULT_USER_ID) ||
            'demo-user';
        const progress = Number(row.progress);
        if (!title || !Number.isFinite(progress) || !userId || !taskType) {
            return res.status(400).json({
                error: `item ${i}: title, userId, taskType, and numeric progress are required`,
            });
        }
        const taskIdRaw =
            row.task_id != null
                ? String(row.task_id).trim()
                : row.taskId != null
                  ? String(row.taskId).trim()
                  : '';
        const taskId = taskIdRaw || `p-${Date.now()}`;
        normalized.push({ taskId, title, progress, userId, taskType });
    }
    try {
        for (const row of normalized) {
            await runQuery(
                `
            DECLARE $task_id AS Utf8;
            DECLARE $title AS Utf8;
            DECLARE $progress AS Int32;
            DECLARE $user_id AS Utf8;
            DECLARE $task_type AS Utf8;
            UPSERT INTO task_progress (task_id, title, progress, updated_at, user_id, task_type)
            VALUES ($task_id, $title, $progress, CurrentUtcTimestamp(), $user_id, $task_type);
        `,
                {
                    $task_id: TypedValues.fromNative(Types.UTF8, row.taskId),
                    $title: TypedValues.fromNative(Types.UTF8, row.title),
                    $progress: TypedValues.fromNative(
                        Types.INT32,
                        Math.round(row.progress)
                    ),
                    $user_id: TypedValues.fromNative(Types.UTF8, row.userId),
                    $task_type: TypedValues.fromNative(Types.UTF8, row.taskType),
                }
            );
        }
        res.json({ success: true, count: normalized.length });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: err.message || String(err) });
    }
});

// Use SERVER_PORT — not PORT. Parcel reads PORT from .env for the dev server;
// sharing PORT makes Parcel bind 3001 and POST /api/* returns 405 (Allow: GET, HEAD).
const PORT = Number(process.env.PORT) || 3001;

async function main() {
    await connectYDB();
    app.listen(PORT, () => {
        console.log(`🚀 Server on http://localhost:${PORT}`);
    });
}

main().catch((err) => {
    console.error('Failed to start:', err);
    process.exit(1);
});


app.get('/api/opened-tasks', async (req, res) => {
    const userId =
        normalizeUserId(firstQueryValue(req.query.userId)) ||
        normalizeUserId(DEFAULT_USER_ID) ||
        'demo-user';
    const dueRaw = req.query.dueDate;
    const completed = false;
    try {
        let resultSets;
        if (dueRaw != null && String(dueRaw).trim() !== '') {
            const dueDate = parseIsoDateAsUtc(dueRaw);
            const { resultSets: rs } = await runQuery(
                `
                DECLARE $user_id AS Utf8;
                DECLARE $due_date AS Date;
                DECLARE $completed AS Bool;
                SELECT user_id AS user_id, id AS id, title AS title,
                       completed AS completed, due_date AS due_date
                FROM tasks
                WHERE user_id = $user_id AND due_date = $due_date AND completed = $completed
                ORDER BY id
            `,
                {
                    $user_id: TypedValues.fromNative(Types.UTF8, userId),
                    $due_date: TypedValues.fromNative(Types.DATE, dueDate),
                    $completed: TypedValues.fromNative(Types.BOOL, completed),
                }
            );
            resultSets = rs;
        } else {
            const { resultSets: rs } = await runQuery(
                `
                DECLARE $user_id AS Utf8;
                DECLARE $completed AS Bool;
                SELECT user_id AS user_id, id AS id, title AS title,
                       completed AS completed, due_date AS due_date
                FROM tasks
                WHERE user_id = $user_id AND completed = $completed
                ORDER BY due_date DESC, id
            `,
                {
                    $user_id: TypedValues.fromNative(Types.UTF8, userId),
                    $completed: TypedValues.fromNative(Types.BOOL, completed),
                }
            );
            resultSets = rs;
        }
        const mapped = rowsFromResultSet(resultSets[0]);
        res.json(rowsMatchingUser(mapped, userId));
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: err.message || String(err) });
    }
});


app.get('/api/planned-tasks', async (req, res) => {
    const userId =
        normalizeUserId(firstQueryValue(req.query.userId)) ||
        normalizeUserId(DEFAULT_USER_ID) ||
        'demo-user';
    const dueRaw = req.query.dueDate;
    const completed = false;
    try {
        let resultSets;
        if (dueRaw != null && String(dueRaw).trim() !== '') {
            const dueDate = parseIsoDateAsUtc(dueRaw);
            const { resultSets: rs } = await runQuery(
                `
                DECLARE $user_id AS Utf8;
                DECLARE $due_date AS Date;
                DECLARE $completed AS Bool;
                SELECT user_id AS user_id, id AS id, title AS title,
                       completed AS completed, due_date AS due_date
                FROM tasks
                WHERE user_id = $user_id AND due_date = $due_date AND completed = $completed
                ORDER BY id
            `,
                {
                    $user_id: TypedValues.fromNative(Types.UTF8, userId),
                    $due_date: TypedValues.fromNative(Types.DATE, dueDate),
                    $completed: TypedValues.fromNative(Types.BOOL, completed),
                }
            );
            resultSets = rs;
        } else {
            const { resultSets: rs } = await runQuery(
                `
                DECLARE $user_id AS Utf8;
                DECLARE $completed AS Bool;
                SELECT user_id AS user_id, id AS id, title AS title,
                       completed AS completed, due_date AS due_date
                FROM tasks
                WHERE user_id = $user_id AND completed = $completed
                ORDER BY due_date DESC, id
            `,
                {
                    $user_id: TypedValues.fromNative(Types.UTF8, userId),
                    $completed: TypedValues.fromNative(Types.BOOL, completed),
                }
            );
            resultSets = rs;
        }
        const mapped = rowsFromResultSet(resultSets[0]);
        res.json(rowsMatchingUser(mapped, userId));
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: err.message || String(err) });
    }
});


app.post('/api/tasks/complete', async (req, res) => {
    const items = Array.isArray(req.body)
        ? req.body
        : Array.isArray(req.body?.items)
          ? req.body.items
          : null;
    if (!items || items.length === 0) {
        return res.status(400).json({
            error:
                'expected non-empty JSON array of { id, userId, completed }',
        });
    }
    const normalized = [];
    for (let i = 0; i < items.length; i++) {
        const row = items[i];
        if (!row || typeof row !== 'object' || Array.isArray(row)) {
            return res
                .status(400)
                .json({ error: `invalid item at index ${i}` });
        }
        const id =
            typeof row.id === 'string' ? row.id.trim() : '';
        const userId =
            normalizeUserId(row.userId) ||
            normalizeUserId(DEFAULT_USER_ID) ||
            'demo-user';
        const completed = Boolean(row.completed);
        const dueDate = row.dueDate ? parseIsoDateAsUtc(row.dueDate) : null;
        const title = row.title ? row.title.trim() : '';
        normalized.push({ id, userId, completed, dueDate, title });
    }
    try {
        for (const row of normalized) {
            await runQuery(
                `
            DECLARE $id AS Utf8;
            DECLARE $user_id AS Utf8;
            DECLARE $completed AS Bool;
            DECLARE $due_date AS Date;
            DECLARE $title AS Utf8;
            UPSERT INTO tasks (id, user_id, completed, due_date, title)
            VALUES ($id, $user_id, $completed, $due_date, $title);
        `,
                {
                    $id: TypedValues.fromNative(Types.UTF8, row.id),
                    $user_id: TypedValues.fromNative(Types.UTF8, row.userId),
                    $completed: TypedValues.fromNative(Types.BOOL, row.completed),
                    $due_date: TypedValues.fromNative(Types.DATE, row.dueDate),
                    $title: TypedValues.fromNative(Types.UTF8, row.title),
                }
            );
        }
        res.json({ success: true, count: normalized.length });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: err.message || String(err) });
    }
});

app.post('/api/tasks/final', async (req, res) => {
    const items = Array.isArray(req.body)
        ? req.body
        : Array.isArray(req.body?.items)
          ? req.body.items
          : null;
    if (!items || items.length === 0) {
        return res.status(400).json({
            error:
                'expected non-empty JSON array of { userId, title, date, id }',
        });
    }
    const normalized = [];
    for (let i = 0; i < items.length; i++) {
        const row = items[i];
        if (!row || typeof row !== 'object' || Array.isArray(row)) {
            return res
                .status(400)
                .json({ error: `invalid item at index ${i}` });
        }
        const userId =
            normalizeUserId(row.userId) ||
            normalizeUserId(DEFAULT_USER_ID) ||
            'demo-user';
        const title = row.title ? row.title.trim() : '';
        const due_date = row.date ? parseIsoDateAsUtc(row.date) : null;
        const id = row.id ? row.id.trim() : '';
        const completed = false;
        normalized.push({ userId, title, due_date, id, completed });
    }
    try {
        for (const row of normalized) {
            await runQuery(
                `
            DECLARE $id AS Utf8;
            DECLARE $user_id AS Utf8;
            DECLARE $title AS Utf8;
            DECLARE $due_date AS Date;
            DECLARE $id AS Utf8;
            UPSERT INTO tasks (id, user_id, title, due_date, completed)
            VALUES ($id, $user_id, $title, $due_date, $completed);
        `,
                {
                    $id: TypedValues.fromNative(Types.UTF8, row.id),
                    $user_id: TypedValues.fromNative(Types.UTF8, row.userId),
                    $completed: TypedValues.fromNative(Types.BOOL, row.completed),
                    $due_date: TypedValues.fromNative(Types.DATE, row.due_date),
                    $title: TypedValues.fromNative(Types.UTF8, row.title),
                }
            );
        }
        res.json({ success: true, count: normalized.length });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: err.message || String(err) });
    }
});

app.post('/api/tasks/remove', async (req, res) => {
    const items = Array.isArray(req.body)
        ? req.body
        : Array.isArray(req.body?.items)
          ? req.body.items
          : null;
    if (!items || items.length === 0) {
        return res.status(400).json({
            error:
                'expected non-empty JSON array of { taskId }',
        });
    }
    const normalized = [];
    for (let i = 0; i < items.length; i++) {
        const taskId = items[i];
        if (!taskId || typeof taskId !== 'string') {
            return res
                .status(400)
                .json({ error: `invalid taskId at index ${i}` });
        }
        normalized.push({ taskId });
    }
    try {
        for (const row of normalized) {
            await runQuery(
                `
            DECLARE $id AS Utf8;
            DECLARE $is_deleted AS Bool;
            UPSERT INTO tasks (id, is_deleted)
            VALUES ($id, $is_deleted);
        `,
                {
                    $id: TypedValues.fromNative(Types.UTF8, row.taskId),
                    $is_deleted: TypedValues.fromNative(Types.BOOL, true),
                }
            );
        }
        res.json({ success: true, count: normalized.length });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: err.message || String(err) });
    }
});


app.post('/api/happy-activity', async (req, res) => {
    const messages = Array.isArray(req.body)
        ? req.body
        : req.body?.messages || req.body?.happyActivity;
    
    if (!messages || messages.length === 0) {
        return res.status(400).json({
            error: 'expected non-empty array of messages'
        });
    }
    
    try {
        const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY;
        const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
            method: "POST",
            headers: {
                "Authorization": `Bearer ${OPENROUTER_API_KEY}`,
                "Content-Type": "application/json",
            },
            body: JSON.stringify({
                "model": "nvidia/nemotron-3-nano-30b-a3b:free", // или другая модель
                "messages": messages
            })
        });
        
        if (!response.ok) {
            throw new Error(`OpenRouter API error: ${response.status}`);
        }
        
        const data = await response.json();

        const assistantMessage = data.choices[0].message;

        res.json({
            role: "assistant",
            content: assistantMessage.content
        });
    } catch (err) {
        console.error("Ошибка:", err);
        res.status(500).json({ 
            role: "assistant",
            content: "Ошибка при обработке запроса. Попробуйте ещё раз."
        });
    }
});

app.post('/api/logging', async (req, res) => {
    const { userId, step } = req.body;
    
    try {
            await runQuery(
                `
            DECLARE $id AS Utf8;
            DECLARE $userId AS Utf8;
            DECLARE $step AS Utf8;
            UPSERT INTO logging (id, user_id, step, time)
            VALUES ($id, $userId, $step, CurrentUtcTimestamp());
        `,
                {
                    $id: TypedValues.fromNative(Types.UTF8, `p-${Date.now()}`),
                    $userId: TypedValues.fromNative(Types.UTF8, userId),
                    $step: TypedValues.fromNative(Types.UTF8, step),

                }
            );
        res.json({ success: true });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: err.message || String(err) });
    }
    
});


app.post('/api/happy-activity-name-logging', async (req, res) => {
    const { userId, happyActivityName, context } = req.body;
    let contextNormalized = context;
    if (typeof contextNormalized === "string") {
        try {
            contextNormalized = JSON.parse(contextNormalized);
        } catch (error) {
            console.warn("Не удалось распарсить context, сохраняем пустой массив.", error);
            contextNormalized = [];
        }
    }
    const contextJson = JSON.stringify(contextNormalized ?? []);
    
    try {
            await runQuery(
                `
            DECLARE $id AS Utf8;
            DECLARE $userId AS Utf8;
            DECLARE $happyActivityName AS Utf8;
            DECLARE $context AS JsonDocument;
            UPSERT INTO happy_activity (id, user_id, name, context, time)
            VALUES ($id, $userId, $happyActivityName, $context, CurrentUtcTimestamp());
        `,
                {
                    $id: TypedValues.fromNative(Types.UTF8, `p-${Date.now()}`),
                    $userId: TypedValues.fromNative(Types.UTF8, userId),
                    $happyActivityName: TypedValues.fromNative(Types.UTF8, happyActivityName),
                    $context: TypedValues.fromNative(Types.JSON_DOCUMENT, contextJson),
                }
            );
        res.json({ success: true });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: err.message || String(err) });
    }
    
});


app.post('/api/detachment', async (req, res) => {
    const { userId, ques1, ques2, ques3, ques4 } = req.body;
    try {
            await runQuery(
                `
            DECLARE $id AS Utf8;
            DECLARE $userId AS Utf8;
            DECLARE $ques1 AS Int8;
            DECLARE $ques2 AS Int8;
            DECLARE $ques3 AS Int8;
            DECLARE $ques4 AS Int8;
            UPSERT INTO detachment (id, user_id, ques1, ques2, ques3, ques4, time)
            VALUES ($id, $userId, $ques1, $ques2, $ques3, $ques4, CurrentUtcTimestamp());
        `,
                {
                    $id: TypedValues.fromNative(Types.UTF8, `p-${Date.now()}`),
                    $userId: TypedValues.fromNative(Types.UTF8, userId),
                    $ques1: TypedValues.fromNative(Types.INT8, ques1),
                    $ques2: TypedValues.fromNative(Types.INT8, ques2),
                    $ques3: TypedValues.fromNative(Types.INT8, ques3),
                    $ques4: TypedValues.fromNative(Types.INT8, ques4),
                }
            );
        res.json({ success: true });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: err.message || String(err) });
    }
    
});


app.post('/api/register', async (req, res) => {
    const { login, password } = req.body;
    const passwordString = password.toString();
    try {
        await runQuery(
            `
            DECLARE $id AS Utf8;
            DECLARE $login AS Utf8;
            DECLARE $passwordString AS Utf8;
            UPSERT INTO users (id, user_id, password, time)
            VALUES ($id, $login, $passwordString, CurrentUtcTimestamp());    
        `,
            {
                $id: TypedValues.fromNative(Types.UTF8, `p-${Date.now()}`),
                $login: TypedValues.fromNative(Types.UTF8, login),
                $passwordString: TypedValues.fromNative(Types.UTF8, passwordString),
            }
        );
        res.json({ success: true });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: err.message || String(err) });
    }
});

app.post('/api/login', async (req, res) => {
    const { login, password } = req.body;
    const passwordString = password.toString();
    try {
        const { resultSets: rs } = await runQuery(
            `
            SELECT * FROM users WHERE user_id = $login AND password = $passwordString
        `,
            {
                $login: TypedValues.fromNative(Types.UTF8, login),
                $passwordString: TypedValues.fromNative(Types.UTF8, passwordString),
            }
        );
        const mapped = rowsFromLoginResultSet(rs[0]);
        if (mapped.length === 0) {
            return res.status(401).json({ error: "Неверный логин или пароль" });
        }
        return res.json(rowsMatchingUser(mapped));
    } catch (err) {
        console.error(err);
        return res.status(500).json({ error: err.message || String(err) });
    }
});


app.post('/api/motivation', async (req, res) => {
    const { role, content } = req.body;
    
    try {
        const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY;
        const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
            method: "POST",
            headers: {
                "Authorization": `Bearer ${OPENROUTER_API_KEY}`,
                "Content-Type": "application/json",
            },
            body: JSON.stringify({
                "model": "nvidia/nemotron-3-nano-30b-a3b:free", // или другая модель
                "messages": [{ role: role, content: content }]
            })
        });
        
        if (!response.ok) {
            throw new Error(`OpenRouter API error: ${response.status}`);
        }
        
        const data = await response.json();

        const assistantMessage = data.choices[0].message;

        res.json({
            role: "assistant",
            content: assistantMessage.content
        });
    } catch (err) {
        console.error("Ошибка:", err);
        res.status(500).json({ 
            role: "assistant",
            content: "💬 Ваш день был продуктивным. Теперь ваше время принадлежит вам. Жизнь не заканчивается на работе. Хорошего отдыха!"
        });
    }
});