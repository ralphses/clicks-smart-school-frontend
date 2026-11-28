"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import content from "./data/login-content.json";
import { loginRequest, setAccessToken } from "./auth-client";
import AuthShell from "./auth-shell";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const E164 = /^\+[1-9]\d{7,14}$/;

function LockIcon() {
    return (
        <svg viewBox="0 0 24 24" aria-hidden="true">
            <rect x="5" y="10" width="14" height="11" rx="2" />
            <path d="M8 10V7a4 4 0 0 1 8 0v3" />
            <circle cx="12" cy="15.5" r="1" />
        </svg>
    );
}

function MailIcon() {
    return (
        <svg viewBox="0 0 24 24" aria-hidden="true">
            <rect x="3" y="5" width="18" height="14" rx="2" />
            <path d="m4 7 8 6 8-6" />
        </svg>
    );
}

function EyeIcon({ crossed }) {
    return (
        <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z" />
            <circle cx="12" cy="12" r="2.5" />
            {crossed && <path d="m4 4 16 16" />}
        </svg>
    );
}

function validate(identifier, password) {
    const errors = {};
    const value = identifier.trim();
    if (!value) errors.identifier = content.errorCopy.requiredIdentifier;
    else if (!EMAIL.test(value) && !E164.test(value))
        errors.identifier = content.errorCopy.invalidIdentifier;
    if (!password) errors.password = content.errorCopy.requiredPassword;
    return errors;
}

function serverMessage(status, code) {
    if (status === 429) return content.errorCopy.rateLimited;
    if (code === "AUTHENTICATION_FAILED" || status === 401)
        return content.errorCopy.invalidCredentials;
    if (code === "UNVERIFIED") return content.errorCopy.unverified;
    if (code === "ACCOUNT_LOCKED") return content.errorCopy.locked;
    return content.errorCopy.unexpected;
}

export default function LoginScreen() {
    const router = useRouter();
    const [identifier, setIdentifier] = useState("");
    const [password, setPassword] = useState("");
    const [visible, setVisible] = useState(false);
    const [errors, setErrors] = useState({});
    const [busy, setBusy] = useState(false);
    const [sessionNotice, setSessionNotice] = useState("");
    const identifierRef = useRef(null);
    const passwordRef = useRef(null);

    useEffect(() => {
        if (window.location.search.includes("reason=session_expired")) {
            setSessionNotice(
                "Your session ended. Please log in again to continue.",
            );
            window.history.replaceState({}, "", "/login");
        }
    }, []);

    function focusFirst(errorMap) {
        window.requestAnimationFrame(() => {
            if (errorMap.identifier) identifierRef.current?.focus();
            else if (errorMap.password) passwordRef.current?.focus();
        });
    }

    async function resolveDestination(accessToken) {
        router.push("/dashboard");
    }

    async function submit(event) {
        event.preventDefault();
        if (busy) return;
        const nextErrors = validate(identifier, password);
        setErrors(nextErrors);
        if (Object.keys(nextErrors).length) {
            focusFirst(nextErrors);
            return;
        }
        setBusy(true);
        setErrors({});
        try {
            const response = await loginRequest(identifier.trim(), password);
            const payload = await response.json().catch(() => ({}));
            if (!response.ok) {
                setErrors({
                    form: serverMessage(response.status, payload?.error?.code),
                });
                return;
            }
            const accessToken = payload?.data?.access_token;
            if (!accessToken) throw new Error("RESOLUTION_FAILED");
            setAccessToken(accessToken);
            await resolveDestination(accessToken);
            setPassword("");
        } catch (error) {
            setErrors({
                form:
                    error?.name === "AbortError" ||
                    error?.message === "TypeError"
                        ? content.errorCopy.offline
                        : content.errorCopy.unexpected,
            });
        } finally {
            setBusy(false);
        }
    }

    return (
        <AuthShell
            title={content.heading}
            description={content.description}
            headingId="css-login-heading"
            className="auth-login"
        >
            {sessionNotice && (
                <div
                    className="auth-public-notice"
                    role="status"
                    aria-live="polite"
                >
                    {sessionNotice}
                </div>
            )}
            <form className="auth-form" onSubmit={submit} noValidate>
                {errors.form && (
                    <div
                        className="auth-public-error"
                        role="alert"
                        aria-live="assertive"
                    >
                        {errors.form}
                    </div>
                )}
                <label htmlFor="css-login-identifier">
                    {content.identifierLabel} <span aria-hidden="true">*</span>
                </label>
                <div
                    className={`auth-input-with-icon ${errors.identifier ? "has-error" : ""}`}
                >
                    <MailIcon />
                    <input
                        ref={identifierRef}
                        id="css-login-identifier"
                        name="identifier"
                        autoComplete="username"
                        value={identifier}
                        onChange={(event) => {
                            setIdentifier(event.target.value);
                            setErrors((current) => ({
                                ...current,
                                identifier: undefined,
                                form: undefined,
                            }));
                        }}
                        aria-invalid={Boolean(errors.identifier)}
                        aria-describedby={
                            errors.identifier
                                ? "css-login-identifier-error"
                                : undefined
                        }
                        placeholder={content.identifierPlaceholder}
                    />
                </div>
                {errors.identifier && (
                    <p
                        className="auth-field-error"
                        id="css-login-identifier-error"
                        role="alert"
                    >
                        {errors.identifier}
                    </p>
                )}
                <label htmlFor="css-login-password">
                    {content.passwordLabel} <span aria-hidden="true">*</span>
                </label>
                <div
                    className={`auth-input-with-action ${errors.password ? "has-error" : ""}`}
                >
                    <LockIcon />
                    <input
                        ref={passwordRef}
                        id="css-login-password"
                        name="password"
                        type={visible ? "text" : "password"}
                        autoComplete="current-password"
                        value={password}
                        onChange={(event) => {
                            setPassword(event.target.value);
                            setErrors((current) => ({
                                ...current,
                                password: undefined,
                                form: undefined,
                            }));
                        }}
                        aria-invalid={Boolean(errors.password)}
                        aria-describedby={
                            errors.password
                                ? "css-login-password-error"
                                : undefined
                        }
                        placeholder={content.passwordPlaceholder}
                    />
                    <button
                        type="button"
                        onClick={() => setVisible((value) => !value)}
                        aria-label={visible ? "Hide password" : "Show password"}
                        aria-pressed={visible}
                    >
                        <EyeIcon crossed={!visible} />
                    </button>
                </div>
                {errors.password && (
                    <p
                        className="auth-field-error"
                        id="css-login-password-error"
                        role="alert"
                    >
                        {errors.password}
                    </p>
                )}
                <div className="auth-forgot">
                    <button
                        type="button"
                        disabled
                        title="Password recovery browser screen is not connected yet."
                    >
                        {content.forgotPassword}
                    </button>
                </div>
                <button
                    className="auth-primary-button"
                    disabled={busy}
                    type="submit"
                >
                    {busy ? "Logging in…" : content.submit}{" "}
                    <span aria-hidden="true">→</span>
                </button>
            </form>
            <p className="auth-form-footer">
                {content.registrationPrompt}{" "}
                <Link href="/register">{content.registrationLink}</Link>
            </p>
        </AuthShell>
    );
}

export { validate };
