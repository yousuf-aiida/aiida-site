// Contact form handler for aiida.com.au (Vercel Serverless Function).
// Replaces the old WordPress admin-ajax.php "aiida_submit_contact" action.
// Sends each enquiry as an email through Microsoft 365 (Microsoft Graph sendMail),
// so no third-party mail service or DNS change is needed.
//
// Required environment variables (Vercel -> Project -> Settings -> Environment Variables):
//   M365_TENANT_ID      Entra ID tenant ID
//   M365_CLIENT_ID      App registration (client) ID
//   M365_CLIENT_SECRET  App registration client secret
//   MAIL_FROM           Mailbox the app is allowed to send as, e.g. info@aiida.com.au
//   MAIL_TO             Where enquiries are delivered (comma-separated allowed), e.g. info@aiida.com.au
// Also used:
//   BLOB_READ_WRITE_TOKEN  Set automatically by the connected private Blob store
//                          "aiida-contact-submissions" (Sydney). Every valid enquiry is
//                          saved there, so nothing is lost even if email is not configured.
// Optional:
//   ALLOWED_ORIGINS     Comma-separated extra origins allowed to post (defaults below)

'use strict';

const { put } = require('@vercel/blob');

const DEFAULT_ORIGINS = ['https://aiida.com.au', 'https://www.aiida.com.au'];

const FIELDS = {
  name:         { label: 'First name',   max: 100 },
  lname:        { label: 'Last name',    max: 100 },
  email:        { label: 'Email',        max: 254 },
  phone:        { label: 'Phone',        max: 40 },
  organization: { label: 'Organisation', max: 200 },
  interest:     { label: 'Interest',     max: 200 },
  orgsize:      { label: 'Organisation size', max: 100 },
  message:      { label: 'Message',      max: 5000 },
  page:         { label: 'Form',         max: 200 },
};

// Best-effort per-instance rate limit (5 submissions / 10 min / IP).
// Add a Vercel Firewall rate-limit rule on /api/contact for a hard limit.
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX = 5;
const hits = new Map();

let cachedToken = null;
let cachedTokenExpiry = 0;

function json(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

function fail(res, status, message, errors) {
  return json(res, status, { success: false, data: errors ? { message, errors } : { message } });
}

function allowedOrigin(origin) {
  if (!origin) return false;
  const extra = (process.env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
  if (DEFAULT_ORIGINS.concat(extra).includes(origin)) return true;
  // Allow this project's own Vercel preview/production URLs for testing.
  return /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(origin) && origin.includes('aiida-site');
}

function rateLimited(ip) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter(t => now - t < RATE_WINDOW_MS);
  list.push(now);
  hits.set(ip, list);
  if (hits.size > 5000) hits.clear();
  return list.length > RATE_MAX;
}

function clean(value, max) {
  if (typeof value !== 'string') return '';
  // Strip control characters except newline/tab, collapse length.
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, max);
}

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function isEmail(s) {
  return /^[^\s@<>()[\]\\,;:"]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(s);
}

async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') {
    try { return JSON.parse(req.body); } catch { return null; }
  }
  return null;
}

async function getToken() {
  if (cachedToken && Date.now() < cachedTokenExpiry) return cachedToken;
  const { M365_TENANT_ID, M365_CLIENT_ID, M365_CLIENT_SECRET } = process.env;
  const resp = await fetch(`https://login.microsoftonline.com/${encodeURIComponent(M365_TENANT_ID)}/oauth2/v2.0/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: M365_CLIENT_ID,
      client_secret: M365_CLIENT_SECRET,
      scope: 'https://graph.microsoft.com/.default',
      grant_type: 'client_credentials',
    }),
  });
  if (!resp.ok) throw new Error(`token_error_${resp.status}`);
  const data = await resp.json();
  cachedToken = data.access_token;
  cachedTokenExpiry = Date.now() + Math.max(0, (data.expires_in - 300)) * 1000;
  return cachedToken;
}

async function sendMail(subject, html, replyTo) {
  const token = await getToken();
  const to = process.env.MAIL_TO.split(',').map(a => a.trim()).filter(Boolean)
    .map(address => ({ emailAddress: { address } }));
  const message = {
    subject,
    body: { contentType: 'HTML', content: html },
    toRecipients: to,
  };
  if (replyTo) message.replyTo = [{ emailAddress: { address: replyTo } }];

  const resp = await fetch(`https://graph.microsoft.com/v1.0/users/${encodeURIComponent(process.env.MAIL_FROM)}/sendMail`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ message, saveToSentItems: false }),
  });
  if (resp.status !== 202) throw new Error(`sendmail_error_${resp.status}`);
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return fail(res, 405, 'Method not allowed.');
  }

  if (!allowedOrigin(req.headers.origin)) {
    return fail(res, 403, 'Request not allowed.');
  }

  const emailReady = ['M365_TENANT_ID', 'M365_CLIENT_ID', 'M365_CLIENT_SECRET', 'MAIL_FROM', 'MAIL_TO']
    .every(k => process.env[k]);
  const storeReady = Boolean(process.env.BLOB_READ_WRITE_TOKEN);
  if (!emailReady && !storeReady) {
    console.error('contact: no delivery method configured');
    return fail(res, 500, 'The form is temporarily unavailable. Please email info@aiida.com.au.');
  }

  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
  if (rateLimited(ip)) {
    return fail(res, 429, 'Too many submissions. Please try again later or email info@aiida.com.au.');
  }

  const body = await readBody(req);
  if (!body) return fail(res, 400, 'Please check the form and try again.');

  // Honeypot: real users never fill this. Pretend success so bots learn nothing.
  if (typeof body.website === 'string' && body.website.trim() !== '') {
    return json(res, 200, { success: true, data: { message: 'Thank you. We will be in touch shortly.' } });
  }

  const data = {};
  for (const [key, cfg] of Object.entries(FIELDS)) data[key] = clean(body[key], cfg.max);

  const errors = {};
  if (!data.name) errors.name = 'Please enter your name.';
  if (!data.email || !isEmail(data.email)) errors.email = 'Please enter a valid email address.';
  if (!data.phone) errors.phone = 'Please enter your phone number.';
  if (data.phone && !/^[0-9+()\-.\s]{6,40}$/.test(data.phone)) errors.phone = 'Please enter a valid phone number.';
  if (Object.keys(errors).length) return fail(res, 422, 'Please check the form and try again.', errors);

  const fullName = [data.name, data.lname].filter(Boolean).join(' ');
  const SOURCES = { contact: 'Contact Us page', claim: 'Complimentary Web App Pen Test claim' };
  const source = SOURCES[data.page] || 'Homepage contact form';
  const prefix = data.page === 'claim' ? 'Pen test claim' : 'Website enquiry';
  const subject = `${prefix}: ${fullName}${data.organization ? ' (' + data.organization + ')' : ''}`
    .replace(/[\r\n]+/g, ' ').slice(0, 200);

  const rows = Object.entries(FIELDS)
    .filter(([key]) => !['name', 'lname', 'page'].includes(key) && data[key])
    .map(([key, cfg]) => `<tr><td style="padding:6px 12px;font-weight:bold;vertical-align:top;color:#1B2A4A">${cfg.label}</td>` +
      `<td style="padding:6px 12px;white-space:pre-wrap">${escapeHtml(data[key])}</td></tr>`)
    .join('');

  const html = `<div style="font-family:Arial,sans-serif;font-size:14px">
<p>New enquiry from the aiida.com.au website (${escapeHtml(source)}).</p>
<table style="border-collapse:collapse">
<tr><td style="padding:6px 12px;font-weight:bold;color:#1B2A4A">Name</td><td style="padding:6px 12px">${escapeHtml(fullName)}</td></tr>
${rows}
</table>
<p style="color:#666;font-size:12px">Reply to this email to respond directly to the sender.</p>
</div>`;

  let emailed = false;
  if (emailReady) {
    try {
      await sendMail(subject, html, data.email);
      emailed = true;
    } catch (err) {
      console.error('contact: send failed', err && err.message);
    }
  }

  let stored = false;
  if (storeReady) {
    const now = new Date();
    const record = { receivedAt: now.toISOString(), source, subject, emailed, ...data };
    const day = now.toISOString().slice(0, 10);
    try {
      await put(`submissions/${day}/${now.toISOString().replace(/[:.]/g, '-')}.json`, JSON.stringify(record, null, 2), {
        access: 'private',
        contentType: 'application/json',
        addRandomSuffix: true,
      });
      stored = true;
    } catch (err) {
      console.error('contact: store failed', err && err.message);
    }
  }

  if (!emailed && !stored) {
    return fail(res, 502, 'Sorry, we could not send your message. Please email info@aiida.com.au.');
  }

  return json(res, 200, { success: true, data: { message: 'Thank you. We will be in touch shortly.' } });
};
