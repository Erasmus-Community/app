//! Outgoing email. With `SMTP_URL` set, mail goes out over SMTP; otherwise it
//! is logged (handy in development — the reset link shows up in the server log).

use lettre::{AsyncSmtpTransport, AsyncTransport, Message, Tokio1Executor, message::MultiPart};

use crate::{AppState, models::User};

pub fn send_password_reset(state: &AppState, user: &User, token: &str) {
    let reset_url = format!("{}/reset-password?token={token}", state.config.app_url);
    let text = format!(
        "Hi {name},\n\nSomeone requested a password reset for your account. If this was you, \
         visit the link below:\n\n{reset_url}\n\nThis link will expire in 2 hours.\n\n\
         If you didn't request this, you can safely ignore this email.\n",
        name = user.name
    );
    let html = format!(
        "<h1>Password Reset</h1><p>Hi {name},</p><p>Someone requested a password reset for your \
         account. If this was you, click the link below:</p><p><a href=\"{reset_url}\">Reset my \
         password</a></p><p>This link will expire in 2 hours.</p><p>If you didn't request this, \
         you can safely ignore this email.</p>",
        name = html_escape(&user.name)
    );
    send(
        state,
        user.email.clone(),
        "Reset your password".into(),
        text,
        html,
    );
}

/// Fire-and-forget (like `deliver_later`): failures are logged, never surfaced.
fn send(state: &AppState, to: String, subject: String, text: String, html: String) {
    let config = state.config.clone();
    tokio::spawn(async move {
        let Some(smtp_url) = &config.smtp_url else {
            tracing::info!("[mail] to={to} subject={subject:?}\n{text}");
            return;
        };
        let result = async {
            let message = Message::builder()
                .from(config.mail_from.parse()?)
                .to(to.parse()?)
                .subject(&subject)
                .multipart(MultiPart::alternative_plain_html(text, html))?;
            AsyncSmtpTransport::<Tokio1Executor>::from_url(smtp_url)?
                .build()
                .send(message)
                .await?;
            anyhow::Ok(())
        }
        .await;
        if let Err(err) = result {
            tracing::error!("[mail] failed to send {subject:?} to {to}: {err:#}");
        }
    });
}

fn html_escape(s: &str) -> String {
    s.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
}
