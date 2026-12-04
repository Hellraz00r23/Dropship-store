import { getAccessToken } from './firebase';

// Helper to encode strings to standard base64url for Gmail API
function base64UrlEncode(str: string) {
  return btoa(unescape(encodeURIComponent(str)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

/**
 * 1. GOOGLE SHEETS API INTEGRATION
 * Creates or appends to a Google Sheet logging dropshipping orders, margins, and dynamic prices.
 */
export async function createDropshipProfitSheet(
  sheetTitle: string,
  ordersData: Array<{
    id: string;
    customer: string;
    total: number;
    profit: number;
    payment: string;
    status: string;
    tracking: string;
  }>
) {
  const token = await getAccessToken();
  if (!token) throw new Error('Not authenticated. Please connect Google Workspace.');

  // Create new Spreadsheet
  const createRes = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      properties: {
        title: sheetTitle,
      },
      sheets: [
        {
          properties: {
            title: 'Live Orders & Margins',
            gridProperties: { rowCount: 100, columnCount: 10 },
          },
        },
      ],
    }),
  });

  if (!createRes.ok) {
    const err = await createRes.json();
    throw new Error(err.error?.message || 'Failed to create Google Sheet');
  }

  const sheetObj = await createRes.json();
  const spreadsheetId = sheetObj.spreadsheetId;

  // Append header row and order rows
  const values = [
    ['Order ID', 'Customer', 'Gross Revenue ($)', 'Net Profit ($)', 'Margin %', 'Payment Channel', 'Fulfillment Status', 'Tracking #'],
    ...ordersData.map((o) => [
      o.id,
      o.customer,
      o.total,
      o.profit,
      `${Math.round((o.profit / (o.total || 1)) * 100)}%`,
      o.payment,
      o.status,
      o.tracking,
    ]),
  ];

  await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/Live%20Orders%20&%20Margins!A1:H${values.length}?valueInputOption=USER_ENTERED`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ values }),
    }
  );

  return {
    spreadsheetId,
    url: `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
  };
}

/**
 * 2. GMAIL API INTEGRATION
 * Sends order receipt, automated marketing trigger, or supplier PO directly via user's Gmail.
 */
export async function sendGmailMessage(options: {
  to: string;
  subject: string;
  bodyText: string;
}) {
  const token = await getAccessToken();
  if (!token) throw new Error('Not authenticated. Please connect Google Workspace.');

  const emailRaw = [
    `To: ${options.to}`,
    `Subject: ${options.subject}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=utf-8',
    '',
    options.bodyText,
  ].join('\r\n');

  const encoded = base64UrlEncode(emailRaw);

  const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ raw: encoded }),
  });

  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.error?.message || 'Failed to send Gmail message');
  }

  return await res.json();
}

/**
 * 3. GOOGLE CALENDAR API INTEGRATION
 * Adds dropshipping operations schedule (e.g. ad scaling audit, restock review).
 */
export async function createCalendarOperationEvent(options: {
  summary: string;
  description: string;
  startTimeIso: string;
  endTimeIso: string;
}) {
  const token = await getAccessToken();
  if (!token) throw new Error('Not authenticated. Please connect Google Workspace.');

  const res = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      summary: options.summary,
      description: options.description,
      start: { dateTime: options.startTimeIso },
      end: { dateTime: options.endTimeIso },
      reminders: {
        useDefault: false,
        overrides: [{ method: 'popup', minutes: 15 }],
      },
    }),
  });

  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.error?.message || 'Failed to create Google Calendar event');
  }

  const data = await res.json();
  return {
    eventId: data.id,
    htmlLink: data.htmlLink,
  };
}

/**
 * 4. GOOGLE DOCS API INTEGRATION
 * Creates dropshipping Product Playbook & Viral Video Ad Script directly in Google Docs.
 */
export async function createGoogleDocPlaybook(title: string, contentBody: string) {
  const token = await getAccessToken();
  if (!token) throw new Error('Not authenticated. Please connect Google Workspace.');

  // Create blank document
  const createRes = await fetch('https://docs.googleapis.com/v1/documents', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ title }),
  });

  if (!createRes.ok) {
    const err = await createRes.json();
    throw new Error(err.error?.message || 'Failed to create Google Doc');
  }

  const docObj = await createRes.json();
  const documentId = docObj.documentId;

  // Insert text into document
  await fetch(`https://docs.googleapis.com/v1/documents/${documentId}:batchUpdate`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      requests: [
        {
          insertText: {
            location: { index: 1 },
            text: contentBody,
          },
        },
      ],
    }),
  });

  return {
    documentId,
    url: `https://docs.google.com/document/d/${documentId}/edit`,
  };
}
