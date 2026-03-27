import type { GTMTag, GTMTrigger, GTMVariable, GTMWorkspaceVersion } from "@shared/schema.ts";

const GTM_BASE_URL = "https://www.googleapis.com/tagmanager/v2";

function getHeaders(token: string) {
  return {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  };
}

function getContainerPath(accountId: string, containerId: string) {
  return `accounts/${accountId}/containers/${containerId}`;
}

export async function checkGTMConnection(token: string, accountId: string, containerId: string): Promise<{ connected: boolean; containerName?: string }> {
  if (!token || !accountId || !containerId) return { connected: false };
  try {
    const res = await fetch(`${GTM_BASE_URL}/${getContainerPath(accountId, containerId)}`, {
      headers: getHeaders(token),
    });
    if (!res.ok) return { connected: false };
    const data = await res.json() as { name?: string };
    return { connected: true, containerName: data.name };
  } catch {
    return { connected: false };
  }
}

export async function listAccounts(token: string): Promise<Array<{ accountId: string; name: string }>> {
  const res = await fetch(`${GTM_BASE_URL}/accounts`, { headers: getHeaders(token) });
  if (!res.ok) throw new Error(`Failed to list accounts: ${res.statusText}`);
  const data = await res.json() as { account?: Array<{ accountId: string; name: string }> };
  return data.account || [];
}

export async function listContainers(token: string, accountId: string): Promise<Array<{ containerId: string; name: string; publicId: string }>> {
  const res = await fetch(`${GTM_BASE_URL}/accounts/${accountId}/containers`, { headers: getHeaders(token) });
  if (!res.ok) throw new Error(`Failed to list containers: ${res.statusText}`);
  const data = await res.json() as { container?: Array<{ containerId: string; name: string; publicId: string }> };
  return data.container || [];
}

// Create a fresh workspace for each operation (avoids "workspace submitted" locks)
export async function createWorkspace(token: string, accountId: string, containerId: string, _name: string): Promise<string> {
  const wsName = `AI-${Date.now()}`;
  const res = await fetch(`${GTM_BASE_URL}/${getContainerPath(accountId, containerId)}/workspaces`, {
    method: "POST",
    headers: getHeaders(token),
    body: JSON.stringify({ name: wsName, description: "GTM AI Manager" }),
  });
  if (!res.ok) {
    const errBody = await res.text();
    console.error("[GTM createWorkspace] error:", errBody);
    // Fallback: try default workspace "1"
    console.warn("[GTM createWorkspace] falling back to default workspace 1");
    return "1";
  }
  const data = await res.json() as { workspaceId?: string };
  const id = data.workspaceId;
  if (!id) throw new Error("No workspaceId returned from GTM");
  console.log("[GTM createWorkspace] created workspace:", id, wsName);
  return id;
}

export async function createTag(token: string, accountId: string, containerId: string, workspaceId: string, tag: GTMTag): Promise<unknown> {
  const p = `${getContainerPath(accountId, containerId)}/workspaces/${workspaceId}/tags`;
  const body = JSON.stringify(tag);
  console.log("[GTM createTag] payload:", body);
  const res = await fetch(`${GTM_BASE_URL}/${p}`, {
    method: "POST",
    headers: getHeaders(token),
    body,
  });
  if (!res.ok) {
    const errBody = await res.text();
    console.error("[GTM createTag] error response:", errBody);
    throw new Error(`Failed to create tag: ${res.statusText} — ${errBody}`);
  }
  return res.json();
}

export async function createTrigger(token: string, accountId: string, containerId: string, workspaceId: string, trigger: GTMTrigger): Promise<unknown> {
  const p = `${getContainerPath(accountId, containerId)}/workspaces/${workspaceId}/triggers`;
  console.log("[GTM createTrigger] payload:", JSON.stringify(trigger));
  const res = await fetch(`${GTM_BASE_URL}/${p}`, {
    method: "POST",
    headers: getHeaders(token),
    body: JSON.stringify(trigger),
  });
  if (!res.ok) {
    const errBody = await res.text();
    console.error("[GTM createTrigger] error response:", errBody);
    throw new Error(`Failed to create trigger: ${res.statusText} — ${errBody}`);
  }
  return res.json();
}

export async function createVariable(token: string, accountId: string, containerId: string, workspaceId: string, variable: GTMVariable): Promise<unknown> {
  const p = `${getContainerPath(accountId, containerId)}/workspaces/${workspaceId}/variables`;
  console.log("[GTM createVariable] payload:", JSON.stringify(variable));
  const res = await fetch(`${GTM_BASE_URL}/${p}`, {
    method: "POST",
    headers: getHeaders(token),
    body: JSON.stringify(variable),
  });
  if (!res.ok) {
    const errBody = await res.text();
    console.error("[GTM createVariable] error response:", errBody);
    throw new Error(`Failed to create variable: ${res.statusText} — ${errBody}`);
  }
  return res.json();
}

export async function publishVersion(token: string, accountId: string, containerId: string, workspaceId: string, version: GTMWorkspaceVersion): Promise<unknown> {
  const versionPath = `${getContainerPath(accountId, containerId)}/workspaces/${workspaceId}/create_version`;
  const versionRes = await fetch(`${GTM_BASE_URL}/${versionPath}`, {
    method: "POST",
    headers: getHeaders(token),
    body: JSON.stringify({ name: version.name, notes: version.notes }),
  });
  if (!versionRes.ok) throw new Error(`Failed to create version: ${versionRes.statusText}`);
  const versionData = await versionRes.json() as { containerVersion?: { containerVersionId: string } };
  const versionId = versionData.containerVersion?.containerVersionId;
  if (!versionId) throw new Error("No version ID returned");

  const publishPath = `${getContainerPath(accountId, containerId)}/versions/${versionId}:publish`;
  const publishRes = await fetch(`${GTM_BASE_URL}/${publishPath}`, {
    method: "POST",
    headers: getHeaders(token),
  });
  if (!publishRes.ok) throw new Error(`Failed to publish version: ${publishRes.statusText}`);
  return publishRes.json();
}
