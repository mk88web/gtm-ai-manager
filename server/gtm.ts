import type { GTMTag, GTMTrigger, GTMVariable, GTMWorkspaceVersion } from "@shared/schema.ts";

const GTM_BASE_URL = "https://www.googleapis.com/tagmanager/v2";

function getHeaders() {
  return {
    Authorization: `Bearer ${process.env.GTM_ACCESS_TOKEN}`,
    "Content-Type": "application/json",
  };
}

function getContainerPath() {
  return `accounts/${process.env.GTM_ACCOUNT_ID}/containers/${process.env.GTM_CONTAINER_ID}`;
}

export async function checkGTMConnection(): Promise<{ connected: boolean; containerName?: string }> {
  if (!process.env.GTM_ACCESS_TOKEN || !process.env.GTM_ACCOUNT_ID || !process.env.GTM_CONTAINER_ID) {
    return { connected: false };
  }
  try {
    const res = await fetch(`${GTM_BASE_URL}/${getContainerPath()}`, {
      headers: getHeaders(),
    });
    if (!res.ok) return { connected: false };
    const data = await res.json() as { name?: string };
    return { connected: true, containerName: data.name };
  } catch {
    return { connected: false };
  }
}

export async function createWorkspace(name: string): Promise<string> {
  const res = await fetch(`${GTM_BASE_URL}/${getContainerPath()}/workspaces`, {
    method: "POST",
    headers: getHeaders(),
    body: JSON.stringify({ name, description: `Created by GTM AI Manager on ${new Date().toISOString()}` }),
  });
  if (!res.ok) throw new Error(`Failed to create workspace: ${res.statusText}`);
  const data = await res.json() as { workspaceId: string };
  return data.workspaceId;
}

export async function createTag(workspaceId: string, tag: GTMTag): Promise<unknown> {
  const path = `${getContainerPath()}/workspaces/${workspaceId}/tags`;
  const res = await fetch(`${GTM_BASE_URL}/${path}`, {
    method: "POST",
    headers: getHeaders(),
    body: JSON.stringify(tag),
  });
  if (!res.ok) throw new Error(`Failed to create tag: ${res.statusText}`);
  return res.json();
}

export async function createTrigger(workspaceId: string, trigger: GTMTrigger): Promise<unknown> {
  const path = `${getContainerPath()}/workspaces/${workspaceId}/triggers`;
  const res = await fetch(`${GTM_BASE_URL}/${path}`, {
    method: "POST",
    headers: getHeaders(),
    body: JSON.stringify(trigger),
  });
  if (!res.ok) throw new Error(`Failed to create trigger: ${res.statusText}`);
  return res.json();
}

export async function createVariable(workspaceId: string, variable: GTMVariable): Promise<unknown> {
  const path = `${getContainerPath()}/workspaces/${workspaceId}/variables`;
  const res = await fetch(`${GTM_BASE_URL}/${path}`, {
    method: "POST",
    headers: getHeaders(),
    body: JSON.stringify(variable),
  });
  if (!res.ok) throw new Error(`Failed to create variable: ${res.statusText}`);
  return res.json();
}

export async function publishVersion(workspaceId: string, version: GTMWorkspaceVersion): Promise<unknown> {
  // First create a version from workspace
  const versionPath = `${getContainerPath()}/workspaces/${workspaceId}/create_version`;
  const versionRes = await fetch(`${GTM_BASE_URL}/${versionPath}`, {
    method: "POST",
    headers: getHeaders(),
    body: JSON.stringify({ name: version.name, notes: version.notes }),
  });
  if (!versionRes.ok) throw new Error(`Failed to create version: ${versionRes.statusText}`);
  const versionData = await versionRes.json() as { containerVersion?: { containerVersionId: string } };

  const versionId = versionData.containerVersion?.containerVersionId;
  if (!versionId) throw new Error("No version ID returned");

  // Then publish the version
  const publishPath = `${getContainerPath()}/versions/${versionId}:publish`;
  const publishRes = await fetch(`${GTM_BASE_URL}/${publishPath}`, {
    method: "POST",
    headers: getHeaders(),
  });
  if (!publishRes.ok) throw new Error(`Failed to publish version: ${publishRes.statusText}`);
  return publishRes.json();
}
