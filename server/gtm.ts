import { google } from "googleapis";
import type { GTMTag, GTMTrigger, GTMVariable, GTMWorkspaceVersion } from "@shared/schema.ts";
import { createOAuth2Client } from "./auth.js";

const GTM_BASE_URL = "https://www.googleapis.com/tagmanager/v2";

function getHeaders(accessToken: string) {
  return {
    Authorization: `Bearer ${accessToken}`,
    "Content-Type": "application/json",
  };
}

function getContainerPath(accountId: string, containerId: string) {
  return `accounts/${accountId}/containers/${containerId}`;
}

export async function listAccounts(accessToken: string, refreshToken?: string) {
  const auth = createOAuth2Client(accessToken, refreshToken);
  const gtm = google.tagmanager({ version: "v2", auth });
  const res = await gtm.accounts.list();
  return res.data.account ?? [];
}

export async function listContainers(
  accessToken: string,
  refreshToken: string | undefined,
  accountId: string
) {
  const auth = createOAuth2Client(accessToken, refreshToken);
  const gtm = google.tagmanager({ version: "v2", auth });
  const res = await gtm.accounts.containers.list({ parent: `accounts/${accountId}` });
  return res.data.container ?? [];
}

export async function checkGTMConnection(
  accessToken?: string,
  accountId?: string,
  containerId?: string
): Promise<{ connected: boolean; containerName?: string }> {
  const token = accessToken || process.env.GTM_ACCESS_TOKEN;
  const acctId = accountId || process.env.GTM_ACCOUNT_ID;
  const contId = containerId || process.env.GTM_CONTAINER_ID;
  if (!token || !acctId || !contId) {
    return { connected: false };
  }
  try {
    const res = await fetch(`${GTM_BASE_URL}/${getContainerPath(acctId, contId)}`, {
      headers: getHeaders(token),
    });
    if (!res.ok) return { connected: false };
    const data = (await res.json()) as { name?: string };
    return { connected: true, containerName: data.name };
  } catch {
    return { connected: false };
  }
}

export async function createWorkspace(
  name: string,
  accessToken?: string,
  accountId?: string,
  containerId?: string
): Promise<string> {
  const token = accessToken || process.env.GTM_ACCESS_TOKEN!;
  const acctId = accountId || process.env.GTM_ACCOUNT_ID!;
  const contId = containerId || process.env.GTM_CONTAINER_ID!;
  const res = await fetch(
    `${GTM_BASE_URL}/${getContainerPath(acctId, contId)}/workspaces`,
    {
      method: "POST",
      headers: getHeaders(token),
      body: JSON.stringify({
        name,
        description: `Created by GTM AI Manager on ${new Date().toISOString()}`,
      }),
    }
  );
  if (!res.ok) throw new Error(`Failed to create workspace: ${res.statusText}`);
  const data = (await res.json()) as { workspaceId: string };
  return data.workspaceId;
}

export async function createTag(
  workspaceId: string,
  tag: GTMTag,
  accessToken?: string,
  accountId?: string,
  containerId?: string
): Promise<unknown> {
  const token = accessToken || process.env.GTM_ACCESS_TOKEN!;
  const acctId = accountId || process.env.GTM_ACCOUNT_ID!;
  const contId = containerId || process.env.GTM_CONTAINER_ID!;
  const path = `${getContainerPath(acctId, contId)}/workspaces/${workspaceId}/tags`;
  const res = await fetch(`${GTM_BASE_URL}/${path}`, {
    method: "POST",
    headers: getHeaders(token),
    body: JSON.stringify(tag),
  });
  if (!res.ok) throw new Error(`Failed to create tag: ${res.statusText}`);
  return res.json();
}

export async function createTrigger(
  workspaceId: string,
  trigger: GTMTrigger,
  accessToken?: string,
  accountId?: string,
  containerId?: string
): Promise<unknown> {
  const token = accessToken || process.env.GTM_ACCESS_TOKEN!;
  const acctId = accountId || process.env.GTM_ACCOUNT_ID!;
  const contId = containerId || process.env.GTM_CONTAINER_ID!;
  const path = `${getContainerPath(acctId, contId)}/workspaces/${workspaceId}/triggers`;
  const res = await fetch(`${GTM_BASE_URL}/${path}`, {
    method: "POST",
    headers: getHeaders(token),
    body: JSON.stringify(trigger),
  });
  if (!res.ok) throw new Error(`Failed to create trigger: ${res.statusText}`);
  return res.json();
}

export async function createVariable(
  workspaceId: string,
  variable: GTMVariable,
  accessToken?: string,
  accountId?: string,
  containerId?: string
): Promise<unknown> {
  const token = accessToken || process.env.GTM_ACCESS_TOKEN!;
  const acctId = accountId || process.env.GTM_ACCOUNT_ID!;
  const contId = containerId || process.env.GTM_CONTAINER_ID!;
  const path = `${getContainerPath(acctId, contId)}/workspaces/${workspaceId}/variables`;
  const res = await fetch(`${GTM_BASE_URL}/${path}`, {
    method: "POST",
    headers: getHeaders(token),
    body: JSON.stringify(variable),
  });
  if (!res.ok) throw new Error(`Failed to create variable: ${res.statusText}`);
  return res.json();
}

export async function publishVersion(
  workspaceId: string,
  version: GTMWorkspaceVersion,
  accessToken?: string,
  accountId?: string,
  containerId?: string
): Promise<unknown> {
  const token = accessToken || process.env.GTM_ACCESS_TOKEN!;
  const acctId = accountId || process.env.GTM_ACCOUNT_ID!;
  const contId = containerId || process.env.GTM_CONTAINER_ID!;
  const containerPath = getContainerPath(acctId, contId);

  const versionPath = `${containerPath}/workspaces/${workspaceId}/create_version`;
  const versionRes = await fetch(`${GTM_BASE_URL}/${versionPath}`, {
    method: "POST",
    headers: getHeaders(token),
    body: JSON.stringify({ name: version.name, notes: version.notes }),
  });
  if (!versionRes.ok)
    throw new Error(`Failed to create version: ${versionRes.statusText}`);
  const versionData = (await versionRes.json()) as {
    containerVersion?: { containerVersionId: string };
  };

  const versionId = versionData.containerVersion?.containerVersionId;
  if (!versionId) throw new Error("No version ID returned");

  const publishPath = `${containerPath}/versions/${versionId}:publish`;
  const publishRes = await fetch(`${GTM_BASE_URL}/${publishPath}`, {
    method: "POST",
    headers: getHeaders(token),
  });
  if (!publishRes.ok)
    throw new Error(`Failed to publish version: ${publishRes.statusText}`);
  return publishRes.json();
}
