export interface SendEmailParams {
  to: string;
  subject: string;
  html: string;
  idempotencyKey?: string;
}

export interface SendEmailResult {
  externalId: string;
}

export interface EmailAdapter {
  sendEmail(params: SendEmailParams): Promise<SendEmailResult>;
}

export class ResendAdapter implements EmailAdapter {
  private readonly apiKey: string;

  constructor(apiKey?: string) {
    const key = apiKey ?? process.env.RESEND_API_KEY;
    if (!key) {
      throw new Error("RESEND_API_KEY environment variable is not set");
    }
    this.apiKey = key;
  }

  async sendEmail(params: SendEmailParams): Promise<SendEmailResult> {
    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.apiKey}`,
      "Content-Type": "application/json",
    };
    if (params.idempotencyKey) {
      headers["Idempotency-Key"] = params.idempotencyKey;
    }

    let response: Response;
    try {
      response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers,
        body: JSON.stringify({
          from: process.env.EMAIL_FROM ?? "noreply@example.com",
          to: params.to,
          subject: params.subject,
          html: params.html,
        }),
        signal: AbortSignal.timeout(30_000),
      });
    } catch (error) {
      if (error instanceof DOMException && error.name === "TimeoutError") {
        throw new Error(
          "Resend API request timed out after 30s (delivery status uncertain)"
        );
      }
      throw error;
    }

    if (!response.ok) {
      const body = await response.text();
      throw new Error(`Resend API error (${response.status}): ${body}`);
    }

    const data = (await response.json()) as { id: string };
    return { externalId: data.id };
  }
}
