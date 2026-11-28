"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
    authenticatedRequest,
    requireAccessToken,
    resolveSchoolContext,
    SessionExpiredError,
} from "./auth-client";
import { WorkspaceShell } from "./setup";

export default function RoleEditorScreen({ roleId = null }) {
    const router = useRouter();
    const editing = Boolean(roleId);
    const [schoolId, setSchoolId] = useState("");
    const [schoolName, setSchoolName] = useState("");
    const [permissions, setPermissions] = useState([]);
    const [selected, setSelected] = useState([]);
    const [groups, setGroups] = useState({});
    const [name, setName] = useState("");
    const [description, setDescription] = useState("");
    const [version, setVersion] = useState(1);
    const [original, setOriginal] = useState({
        name: "",
        description: "",
        selected: [],
    });
    const [search, setSearch] = useState("");
    const [openGroups, setOpenGroups] = useState({});
    const [state, setState] = useState("loading");
    const [error, setError] = useState("");
    const [saving, setSaving] = useState(false);
    const [impact, setImpact] = useState(0);

    async function load() {
        try {
            const token = await requireAccessToken();
            const context = await resolveSchoolContext(token);
            if (context.kind !== "selected") throw new Error("NO_CONTEXT");
            const id = context.data.school_id;
            setSchoolId(id);
            setSchoolName(context.data.school_name || "");
            const catalogueResponse = await authenticatedRequest(
                `/schools/${encodeURIComponent(id)}/permissions`,
                token,
            );
            if (!catalogueResponse.ok)
                throw new Error(
                    catalogueResponse.status === 403 ? "FORBIDDEN" : "LOAD",
                );
            const catalogue = await catalogueResponse.json();
            const list = Array.isArray(catalogue?.data?.permissions)
                ? catalogue.data.permissions
                : [];
            setPermissions(list);
            setGroups(
                list.reduce((acc, permission) => {
                    const group =
                        permission.module ||
                        permission.key.split(".")[0] ||
                        "Other";
                    (acc[group] ||= []).push(permission);
                    return acc;
                }, {}),
            );
            if (editing) {
                const roleResponse = await authenticatedRequest(
                    `/schools/${encodeURIComponent(id)}/roles/${encodeURIComponent(roleId)}`,
                    token,
                );
                if (!roleResponse.ok)
                    throw new Error(
                        roleResponse.status === 403
                            ? "FORBIDDEN"
                            : roleResponse.status === 404
                              ? "NOT_FOUND"
                              : "LOAD",
                    );
                const rolePayload = await roleResponse.json();
                const role = rolePayload?.data || {};
                if (role.origin !== "custom" || role.editable !== true)
                    throw new Error("READ_ONLY");
                const roleKeys = Array.isArray(role.permissions)
                    ? role.permissions
                    : [];
                setName(role.label || "");
                setDescription(role.description || "");
                setSelected(roleKeys);
                setVersion(Number(role.version || 1));
                setImpact(Number(role.assigned_members_count || 0));
                setOriginal({
                    name: role.label || "",
                    description: role.description || "",
                    selected: roleKeys,
                });
            }
            setState("ready");
        } catch (loadError) {
            if (loadError instanceof SessionExpiredError) {
                router.replace("/login?reason=session_expired");
                return;
            }
            setState(
                loadError.message === "FORBIDDEN"
                    ? "forbidden"
                    : loadError.message === "NOT_FOUND"
                      ? "not-found"
                      : loadError.message === "READ_ONLY"
                        ? "readonly"
                        : "error",
            );
            setError(
                loadError.message === "FORBIDDEN"
                    ? "You do not have permission to edit roles."
                    : loadError.message === "READ_ONLY"
                      ? "System roles are read-only."
                      : "We could not load this role.",
            );
        }
    }

    useEffect(() => {
        void load();
    }, [roleId]);

    const visibleGroups = useMemo(
        () =>
            Object.entries(groups)
                .map(([group, items]) => [
                    group,
                    items.filter((permission) =>
                        `${permission.label} ${permission.key} ${permission.description}`
                            .toLowerCase()
                            .includes(search.trim().toLowerCase()),
                    ),
                ])
                .filter(([, items]) => items.length),
        [groups, search],
    );
    const changed =
        name.trim() !== original.name ||
        description.trim() !== original.description ||
        selected.slice().sort().join("|") !==
            original.selected.slice().sort().join("|");
    const removed = original.selected.filter((key) => !selected.includes(key));
    const added = selected.filter((key) => !original.selected.includes(key));
    const toggle = (key) =>
        setSelected((current) =>
            current.includes(key)
                ? current.filter((item) => item !== key)
                : [...current, key],
        );
    const toggleGroup = (items) => {
        const keys = items.map((item) => item.key);
        setSelected((current) =>
            keys.every((key) => current.includes(key))
                ? current.filter((key) => !keys.includes(key))
                : [...new Set([...current, ...keys])],
        );
    };

    async function submit(event) {
        event.preventDefault();
        if (
            !name.trim() ||
            selected.length === 0 ||
            saving ||
            (editing && !changed)
        )
            return;
        if (
            editing &&
            removed.length > 0 &&
            !window.confirm(
                `These changes may affect up to ${impact} assigned staff. Continue?`,
            )
        )
            return;
        setSaving(true);
        setError("");
        try {
            const token = await requireAccessToken();
            const path = editing
                ? `/schools/${encodeURIComponent(schoolId)}/roles/${encodeURIComponent(roleId)}`
                : `/schools/${encodeURIComponent(schoolId)}/roles`;
            const response = await authenticatedRequest(path, token, {
                method: editing ? "PATCH" : "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Idempotency-Key": crypto.randomUUID(),
                },
                body: JSON.stringify({
                    name: name.trim(),
                    description: description.trim() || null,
                    permission_keys: selected,
                    ...(editing ? { expected_version: version } : {}),
                }),
            });
            const payload = await response.json().catch(() => ({}));
            if (!response.ok) {
                setError(
                    response.status === 409
                        ? "This role changed elsewhere. Reload before saving."
                        : response.status === 422
                          ? payload?.message ||
                            "Check the highlighted role details."
                          : payload?.message || "We could not save this role.",
                );
                return;
            }
            router.push(
                `/dashboard/staff/roles?role=${encodeURIComponent(payload?.data?.public_id || roleId || "")}`,
            );
        } catch (saveError) {
            if (saveError instanceof SessionExpiredError)
                router.replace("/login?reason=session_expired");
            else
                setError(
                    "The request could not be completed. Please try again.",
                );
        } finally {
            setSaving(false);
        }
    }

    const content =
        state === "loading" ? (
            <main className="roles-page roles-state">Loading role editor…</main>
        ) : state !== "ready" ? (
            <main className="roles-page roles-state" role="alert">
                <p>{error}</p>
                <button type="button" onClick={() => void load()}>
                    Try again
                </button>
            </main>
        ) : (
            <main className="roles-page create-role-page">
                <div className="roles-breadcrumb">
                    Staff Management <span>→</span> Roles &amp; Permissions{" "}
                    <span>→</span> {editing ? "Edit Role" : "Create Role"}
                </div>
                <header className="roles-header">
                    <div>
                        <p className="adm002-eyebrow">{schoolName}</p>
                        <h1>
                            {editing
                                ? "Edit Custom Role"
                                : "Create Custom Role"}
                        </h1>
                        <p>
                            {editing
                                ? "Update this school-scoped role and its inherited permissions."
                                : "Create a school-scoped role from the permissions you are allowed to grant."}
                        </p>
                    </div>
                    <button
                        type="button"
                        className="roles-back"
                        onClick={() => router.push("/dashboard/staff/roles")}
                    >
                        ← Back to Roles
                    </button>
                </header>
                <form onSubmit={submit}>
                    <div className="create-role-grid">
                        <section className="roles-card create-role-card">
                            <h2>1. Role Details</h2>
                            <label>
                                Role name
                                <input
                                    required
                                    maxLength={120}
                                    value={name}
                                    onChange={(event) =>
                                        setName(event.target.value)
                                    }
                                    placeholder="e.g. Academic Coordinator"
                                />
                            </label>
                            <label>
                                Description
                                <textarea
                                    maxLength={500}
                                    value={description}
                                    onChange={(event) =>
                                        setDescription(event.target.value)
                                    }
                                    placeholder="Optional description"
                                />
                                <small>{description.length}/500</small>
                            </label>
                        </section>
                        <aside className="create-role-summary">
                            <strong>
                                {editing ? "Custom Role" : "Custom Role"}
                            </strong>
                            <span>{selected.length} permissions selected</span>
                            <p>
                                {editing
                                    ? `${impact} assigned staff may be affected by permission changes.`
                                    : "Will be assignable to staff after creation."}
                            </p>
                        </aside>
                    </div>
                    <section className="roles-card create-permissions-card">
                        <div className="create-permissions-head">
                            <div>
                                <h2>2. Configure Permissions</h2>
                                <p>
                                    Select only permissions within your
                                    authorized grant scope.
                                </p>
                            </div>
                            <input
                                value={search}
                                onChange={(event) =>
                                    setSearch(event.target.value)
                                }
                                placeholder="Search permissions…"
                                aria-label="Search permissions"
                            />
                        </div>
                        {visibleGroups.length ? (
                            visibleGroups.map(([group, items]) => {
                                const allSelected = items.every((item) =>
                                    selected.includes(item.key),
                                );
                                const isOpen = openGroups[group] === true;
                                return (
                                    <section
                                        className="create-permission-group"
                                        key={group}
                                    >
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setOpenGroups((current) => ({
                                                    ...current,
                                                    [group]: !isOpen,
                                                }))
                                            }
                                            aria-expanded={isOpen}
                                        >
                                            <span>
                                                <strong>{group}</strong>
                                                <small>
                                                    {items.length} permissions
                                                </small>
                                            </span>
                                            <i>{isOpen ? "−" : "+"}</i>
                                        </button>
                                        {isOpen && (
                                            <div className="create-permission-items">
                                                <label className="create-select-all">
                                                    <input
                                                        type="checkbox"
                                                        checked={allSelected}
                                                        onChange={() =>
                                                            toggleGroup(items)
                                                        }
                                                    />{" "}
                                                    Select all in {group}
                                                </label>
                                                {items.map((permission) => (
                                                    <label key={permission.key}>
                                                        <input
                                                            type="checkbox"
                                                            checked={selected.includes(
                                                                permission.key,
                                                            )}
                                                            onChange={() =>
                                                                toggle(
                                                                    permission.key,
                                                                )
                                                            }
                                                        />
                                                        <span>
                                                            <strong>
                                                                {
                                                                    permission.label
                                                                }
                                                            </strong>
                                                            <small>
                                                                {
                                                                    permission.description
                                                                }
                                                            </small>
                                                        </span>
                                                    </label>
                                                ))}
                                            </div>
                                        )}
                                    </section>
                                );
                            })
                        ) : (
                            <p className="roles-empty">
                                No permissions match your search.
                            </p>
                        )}
                    </section>
                    {editing && changed && (
                        <section className="roles-card role-change-summary">
                            <h2>Review Changes</h2>
                            <p>
                                {added.length} added · {removed.length} removed
                                · {selected.length - added.length} unchanged
                            </p>
                            <p>
                                Direct permissions and other role assignments
                                are preserved.
                            </p>
                        </section>
                    )}
                    {error && (
                        <p className="create-role-error" role="alert">
                            {error}
                        </p>
                    )}
                    <footer className="create-role-actions">
                        <button
                            type="button"
                            className="roles-back"
                            onClick={() =>
                                router.push("/dashboard/staff/roles")
                            }
                        >
                            Cancel
                        </button>
                        {editing && (
                            <button
                                type="button"
                                className="roles-back"
                                onClick={() => {
                                    setName(original.name);
                                    setDescription(original.description);
                                    setSelected(original.selected);
                                }}
                            >
                                Reset Changes
                            </button>
                        )}
                        <button
                            type="submit"
                            className="roles-create"
                            disabled={
                                saving ||
                                !name.trim() ||
                                selected.length === 0 ||
                                (editing && !changed)
                            }
                        >
                            {saving
                                ? "Saving…"
                                : editing
                                  ? "Save Changes"
                                  : "Create Role"}
                        </button>
                    </footer>
                </form>
            </main>
        );
    return (
        <WorkspaceShell
            schoolName={schoolName}
            activeItem="Roles & Permissions"
        >
            {content}
        </WorkspaceShell>
    );
}
