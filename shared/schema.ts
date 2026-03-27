export interface GTMAccount {
  accountId: string;
  name: string;
}

export interface GTMContainer {
  containerId: string;
  name: string;
  publicId?: string;
}

export interface GTMTag {
  accountId: string;
  containerId: string;
  name: string;
  type: string;
  parameter?: GTMParameter[];
  firingTriggerId?: string[];
}

export interface GTMTrigger {
  accountId: string;
  containerId: string;
  name: string;
  type: string;
  filter?: GTMCondition[];
  customEventFilter?: GTMCondition[];
}

export interface GTMVariable {
  accountId: string;
  containerId: string;
  name: string;
  type: string;
  parameter?: GTMParameter[];
}

export interface GTMParameter {
  type: "template" | "integer" | "boolean" | "list" | "map" | "tagReference" | "triggerReference";
  key: string;
  value?: string;
  list?: GTMParameter[];
  map?: GTMParameter[];
}

export interface GTMCondition {
  type: string;
  parameter: GTMParameter[];
}

export interface GTMWorkspaceVersion {
  accountId: string;
  containerId: string;
  name: string;
  notes?: string;
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface ChatRequest {
  message: string;
  history: ChatMessage[];
}

export interface GTMPayload {
  type: "tag" | "trigger" | "variable" | "workspace";
  name: string;
  description?: string;
  config: Record<string, unknown>;
}

export interface ChatResponse {
  message: string;
  gtmPayload?: GTMPayload;
}

export interface GTMItem {
  id: string;
  type: string;
  name: string;
  createdAt: string;
  status: "published" | "draft";
}

export interface AuthStatus {
  authenticated: boolean;
  selectedAccountId?: string;
  selectedContainerId?: string;
}
