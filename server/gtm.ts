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

type GTMWorkspaceInfo = {
  workspaceId: string;
  name: string;
  workspaceStatus?: string;
};

// List all workspaces in a container
async function listWorkspaces(token: string, accountId: string, containerId: string): Promise<GTMWorkspaceInfo[]> {
  const res = await fetch(`${GTM_BASE_URL}/${getContainerPath(accountId, containerId)}/workspaces`, {
    headers: getHeaders(token),
  });
  if (!res.ok) return [];
  const data = await res.json() as { workspace?: GTMWorkspaceInfo[] };
  return data.workspace || [];
}

// Delete a workspace by id
async function deleteWorkspace(token: string, accountId: string, containerId: string, workspaceId: string): Promise<void> {
  await fetch(`${GTM_BASE_URL}/${getContainerPath(accountId, containerId)}/workspaces/${workspaceId}`, {
    method: "DELETE",
    headers: getHeaders(token),
  });
}

// Get a usable (non-submitted) workspace id — prefer Default Workspace, never create new ones
export async function createWorkspace(token: string, accountId: string, containerId: string, _name: string): Promise<string> {
  const workspaces = await listWorkspaces(token, accountId, containerId);
  console.log("[GTM createWorkspace] existing workspaces:", JSON.stringify(workspaces.map(w => ({ id: w.workspaceId, name: w.name, status: w.workspaceStatus }))));

  const nonSubmitted = workspaces.filter(w => w.workspaceStatus !== "workspaceStatus.submitted");

  // Prefer "Default Workspace" if available and not submitted
  const defaultWs = nonSubmitted.find(w => w.name.toLowerCase().includes("default"));
  if (defaultWs) {
    console.log("[GTM createWorkspace] using Default Workspace:", defaultWs.workspaceId);
    return defaultWs.workspaceId;
  }

  // Fall back to any non-submitted workspace
  if (nonSubmitted.length > 0) {
    console.log("[GTM createWorkspace] using existing workspace:", nonSubmitted[0].workspaceId, nonSubmitted[0].name);
    return nonSubmitted[0].workspaceId;
  }

  // All submitted — try to free up an AI workspace
  const aiWorkspaces = workspaces.filter(w => w.name.startsWith("AI-"));
  if (aiWorkspaces.length > 0) {
    console.log("[GTM createWorkspace] all submitted — deleting AI workspace:", aiWorkspaces[0].workspaceId);
    await deleteWorkspace(token, accountId, containerId, aiWorkspaces[0].workspaceId);
  } else if (workspaces.length >= 3) {
    throw new Error(
      "WORKSPACE_ALL_SUBMITTED: Tutti i workspace GTM sono in stato 'submitted'. " +
      "Vai su tagmanager.google.com → Versioni → pubblica o scarta la versione in attesa, poi riprova."
    );
  }

  // Create new workspace only as last resort
  const wsName = `AI-${Date.now()}`;
  const res = await fetch(`${GTM_BASE_URL}/${getContainerPath(accountId, containerId)}/workspaces`, {
    method: "POST",
    headers: getHeaders(token),
    body: JSON.stringify({ name: wsName, description: "GTM AI Manager" }),
  });
  if (!res.ok) {
    const errBody = await res.text();
    console.error("[GTM createWorkspace] create error:", errBody);
    throw new Error(`Impossibile creare workspace GTM: ${res.statusText} — ${errBody}`);
  }
  const data = await res.json() as { workspaceId?: string };
  const id = data.workspaceId;
  if (!id) throw new Error("No workspaceId returned from GTM");
  console.log("[GTM createWorkspace] created new workspace:", id, wsName);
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
