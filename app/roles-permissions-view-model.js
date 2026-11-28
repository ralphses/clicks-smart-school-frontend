const ACTION_LABELS = {
  read: 'View',
  manage: 'Manage',
  create: 'Create',
  update: 'Update',
  delete: 'Delete',
  assign: 'Assign',
  revoke: 'Revoke',
  approve: 'Approve',
  export: 'Export',
  publish: 'Publish',
  review: 'Review',
  submit: 'Submit',
  send: 'Send',
  apply: 'Apply',
  execute: 'Run',
};

function humanizeKey(key) {
  const parts = String(key || '').split('.');
  const action = ACTION_LABELS[parts.at(-1)] || parts.at(-1) || 'Access';
  const resource = (parts.length > 1 ? parts.slice(0, -1) : parts)
    .join(' ')
    .replace(/[-_]/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
  return `${action} ${resource}`.trim();
}

function categoryFor(key) {
  const prefix = String(key || '').split('.')[0].trim();
  return prefix ? prefix.replace(/[-_]/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase()) : 'Other permissions';
}

export function adaptRoles(payload) {
  const roles = Array.isArray(payload) ? payload : [];
  return roles.map((role) => {
    const details = Array.isArray(role.permission_details) ? role.permission_details : [];
    const detailByKey = new Map(details.filter((item) => item?.key).map((item) => [item.key, item]));
    const keys = Array.from(new Set([
      ...(Array.isArray(role.permissions) ? role.permissions : []),
      ...details.map((item) => item?.key).filter(Boolean),
    ]));
    const permissions = keys.map((key) => {
      const detail = detailByKey.get(key) || {};
      return {
        id: detail.public_id || null,
        key,
        label: detail.label || humanizeKey(key),
        description: detail.description || '',
        scope: detail.scope || null,
        category: categoryFor(key),
      };
    });
    const groups = permissions.reduce((result, permission) => {
      const current = result[permission.category] || [];
      current.push(permission);
      result[permission.category] = current;
      return result;
    }, {});
    return {
      id: role.public_id || role.key,
      key: role.key,
      label: role.label || humanizeKey(role.key),
      description: role.description || 'No description provided by the server.',
      origin: role.origin || 'system',
      status: role.status || 'active',
      protected: Boolean(role.protected),
      editable: Boolean(role.editable),
      archivable: Boolean(role.archivable),
      permissionCount: Number.isFinite(Number(role.permission_count)) ? Number(role.permission_count) : permissions.length,
      assignedMembersCount: Number.isFinite(Number(role.assigned_members_count)) ? Number(role.assigned_members_count) : 0,
      updatedAt: role.updated_at || null,
      version: Number(role.version || 1),
      permissions,
      groups,
    };
  });
}

export function assignedStaffForRole(memberships, roleKey) {
  return (Array.isArray(memberships) ? memberships : []).filter((membership) => (
    Array.isArray(membership.roles) && membership.roles.some((role) => role.key === roleKey)
  ));
}
