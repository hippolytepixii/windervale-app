import {
  User, Profile, Project, ProjectMember, LegalDocument, LegalAcceptance,
  Connection, WorkspaceTask, CaptureItem, StudioAsset, Milestone,
  ProjectMemoryItem, DecisionItem, RightRecord, AgreementItem,
  FinancialTransaction, MoneySummary, OutcomeItem, CreditItem,
  LibraryArticle, FundGrant, NotificationItem, DistributionRecord,
  WaterfallReport, PendingActionItem, Workspace, WorkspaceMember,
  RightsHistoryItem, WorkspaceActivityItem, WorkspaceSearchResult,
  IpSlipSheet
} from '../types';

const API_BASE = '/api';

function getHeaders(auth = true): HeadersInit {
  const headers: HeadersInit = {
    'Content-Type': 'application/json',
  };
  if (auth) {
    const token = localStorage.getItem('windervale_token');
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
  }
  return headers;
}

async function handleResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let errorMsg = 'Request failed';
    try {
      const data = await res.json();
      errorMsg = data.error || errorMsg;
    } catch {
      errorMsg = `HTTP Error ${res.status}: ${res.statusText}`;
    }
    throw new Error(errorMsg);
  }
  return res.json();
}

export const api = {
  // File upload for profile picture and government ID
  async uploadFile(
    fileBase64: string,
    filename?: string,
    kind?: 'avatar' | 'id_document'
  ): Promise<{ url: string; filename: string }> {
    const res = await fetch(`${API_BASE}/upload`, {
      method: 'POST',
      headers: getHeaders(false),
      body: JSON.stringify({ file: fileBase64, filename, kind }),
    });
    return handleResponse(res);
  },

  // Auth
  async checkUsername(username: string): Promise<{ available: boolean; username: string; error?: string }> {
    try {
      const res = await fetch(`${API_BASE}/auth/check-username?username=${encodeURIComponent(username)}`, {
        headers: getHeaders(false),
      });
      return handleResponse(res);
    } catch (err: any) {
      return { available: false, username, error: err.message || 'Check failed' };
    }
  },

  async checkEmail(email: string): Promise<{ exists: boolean; name?: string; approval_status?: string }> {
    try {
      const res = await fetch(`${API_BASE}/auth/check-email?email=${encodeURIComponent(email)}`, {
        headers: getHeaders(false),
      });
      return handleResponse(res);
    } catch {
      return { exists: false };
    }
  },

  async register(data: any): Promise<{ token: string; user: User; profile: Profile }> {
    const res = await fetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: getHeaders(false),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async login(email: string, password: string): Promise<{ token: string; user: User; profile: Profile; legal_acceptances: LegalAcceptance[] }> {
    const res = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: getHeaders(false),
      body: JSON.stringify({ email, password }),
    });
    return handleResponse(res);
  },

  async oauthLogin(provider: 'google' | 'apple', data: { email: string; password?: string; name?: string; avatar_url?: string }): Promise<{
    registered: boolean;
    isNewUser?: boolean;
    token?: string;
    user?: User;
    profile?: Profile;
    legal_acceptances?: LegalAcceptance[];
    email?: string;
    name?: string;
    message?: string;
  }> {
    const res = await fetch(`${API_BASE}/auth/oauth`, {
      method: 'POST',
      headers: getHeaders(false),
      body: JSON.stringify({ provider, ...data }),
    });
    return handleResponse(res);
  },

  async getMe(): Promise<{ user: User; profile: Profile; legal_acceptances: LegalAcceptance[]; sessions: any[] }> {
    const res = await fetch(`${API_BASE}/auth/me`, {
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  async updateProfile(data: Partial<Profile>): Promise<{ profile: Profile }> {
    const res = await fetch(`${API_BASE}/auth/profile`, {
      method: 'PUT',
      headers: getHeaders(true),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async updatePrivacy(data: { visibility?: string; location_visibility?: boolean }): Promise<{ success: boolean; message: string }> {
    const res = await fetch(`${API_BASE}/auth/privacy`, {
      method: 'PUT',
      headers: getHeaders(true),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async verifyEmail(): Promise<{ success: boolean; message: string }> {
    const res = await fetch(`${API_BASE}/auth/verify-email`, {
      method: 'POST',
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  async resetPassword(currentPassword: string, newPassword: string): Promise<{ success: boolean; token?: string; message: string }> {
    const res = await fetch(`${API_BASE}/auth/reset-password`, {
      method: 'POST',
      headers: getHeaders(true),
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    const data = await handleResponse(res);
    if (data?.token) {
      localStorage.setItem('windervale_token', data.token);
    }
    return data;
  },

  async requestPasswordReset(email: string, provider: 'email' | 'google' | 'apple' = 'email'): Promise<{ success: boolean; autoSent?: boolean; message: string }> {
    const res = await fetch(`${API_BASE}/auth/forgot-password`, {
      method: 'POST',
      headers: getHeaders(false),
      body: JSON.stringify({ email, provider }),
    });
    return handleResponse(res);
  },

  async completePasswordReset(email: string, resetCode: string, newPassword: string): Promise<{ success: boolean; message: string }> {
    const res = await fetch(`${API_BASE}/auth/complete-password-reset`, {
      method: 'POST',
      headers: getHeaders(false),
      body: JSON.stringify({ email, resetCode, newPassword }),
    });
    return handleResponse(res);
  },

  async deleteAccount(): Promise<{ success: boolean; message: string }> {
    const res = await fetch(`${API_BASE}/auth/account`, {
      method: 'DELETE',
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  // Legal
  async getLegalDocuments(): Promise<{ documents: LegalDocument[] }> {
    const res = await fetch(`${API_BASE}/legal/documents`);
    return handleResponse(res);
  },

  async acceptLegal(doc_type: string, doc_version: string): Promise<any> {
    const res = await fetch(`${API_BASE}/legal/accept`, {
      method: 'POST',
      headers: getHeaders(true),
      body: JSON.stringify({ doc_type, doc_version }),
    });
    return handleResponse(res);
  },

  // Map & Discovery
  async getCreatives(params?: { discipline?: string; location?: string; search?: string }): Promise<{ creatives: Profile[] }> {
    const query = new URLSearchParams(params as any).toString();
    const res = await fetch(`${API_BASE}/map/creatives?${query}`, {
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  async getProfile(userId: string): Promise<{ user: User; profile: Profile; credits: any[] }> {
    const res = await fetch(`${API_BASE}/profile/${userId}`);
    return handleResponse(res);
  },

  // Connections
  async getConnections(): Promise<{ connections: Connection[] }> {
    const res = await fetch(`${API_BASE}/connections`, {
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  async sendConnection(recipient_id: string, message: string): Promise<{ success: boolean; connectionId: string }> {
    const res = await fetch(`${API_BASE}/connections`, {
      method: 'POST',
      headers: getHeaders(true),
      body: JSON.stringify({ recipient_id, message }),
    });
    return handleResponse(res);
  },

  async respondConnection(id: string, status: 'accepted' | 'declined'): Promise<{ success: boolean; status: string }> {
    const res = await fetch(`${API_BASE}/connections/${id}`, {
      method: 'PUT',
      headers: getHeaders(true),
      body: JSON.stringify({ status }),
    });
    return handleResponse(res);
  },

  async acceptConnection(id: string): Promise<{ success: boolean; status: string }> {
    const res = await fetch(`${API_BASE}/connections/${id}/accept`, {
      method: 'POST',
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  async declineConnection(id: string): Promise<{ success: boolean; status: string }> {
    const res = await fetch(`${API_BASE}/connections/${id}/decline`, {
      method: 'POST',
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  async getConnectionMessages(id: string): Promise<{ messages: any[] }> {
    const res = await fetch(`${API_BASE}/connections/${id}/messages`, {
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  async sendConnectionMessage(id: string, content: string): Promise<{ message: any }> {
    const res = await fetch(`${API_BASE}/connections/${id}/messages`, {
      method: 'POST',
      headers: getHeaders(true),
      body: JSON.stringify({ content }),
    });
    return handleResponse(res);
  },


  async submitVerification(): Promise<{ success: boolean }> {
    const res = await fetch(`${API_BASE}/auth/submit-verification`, {
      method: 'POST',
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  // Projects
  async getProjects(workspaceId?: string): Promise<{ projects: Project[] }> {
    const query = workspaceId ? `?workspace_id=${encodeURIComponent(workspaceId)}` : '';
    const res = await fetch(`${API_BASE}/projects${query}`, {
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  async createProject(data: Partial<Project>): Promise<{ project: Project }> {
    const res = await fetch(`${API_BASE}/projects`, {
      method: 'POST',
      headers: getHeaders(true),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async getProject(id: string): Promise<{ project: Project; members: ProjectMember[]; userRole: 'owner' | 'member' | 'viewer' }> {
    const res = await fetch(`${API_BASE}/projects/${id}`, {
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  async updateProject(id: string, data: Partial<Project>): Promise<{ project: Project }> {
    const res = await fetch(`${API_BASE}/projects/${id}`, {
      method: 'PUT',
      headers: getHeaders(true),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async deleteProject(id: string): Promise<{ success: boolean }> {
    const res = await fetch(`${API_BASE}/projects/${id}`, {
      method: 'DELETE',
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  async duplicateProject(projectId: string): Promise<{ success: boolean; project: { id: string; title: string } }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/duplicate`, {
      method: 'POST',
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  async exportProjectSummary(projectId: string): Promise<any> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/export-summary`, {
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  async getAnnouncements(projectId: string): Promise<{ announcements: any[] }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/announcements`, {
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  async createAnnouncement(projectId: string, data: { title: string; content: string; priority?: string }): Promise<{ success: boolean; id: string }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/announcements`, {
      method: 'POST',
      headers: getHeaders(true),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async deleteAnnouncement(projectId: string, id: string): Promise<{ success: boolean }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/announcements/${id}`, {
      method: 'DELETE',
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  async getInvitations(projectId: string): Promise<{ invitations: any[] }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/invitations`, {
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  async sendEmailInvitation(projectId: string, data: { email: string; role?: string; projectRole?: string; contributionArea?: string }): Promise<{ success: boolean; id: string }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/invitations/email`, {
      method: 'POST',
      headers: getHeaders(true),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async revokeInvitation(projectId: string, id: string): Promise<{ success: boolean }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/invitations/${id}`, {
      method: 'DELETE',
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  async transferOwnership(projectId: string, newOwnerUserId: string): Promise<{ success: boolean }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/transfer-ownership`, {
      method: 'POST',
      headers: getHeaders(true),
      body: JSON.stringify({ newOwnerUserId }),
    });
    return handleResponse(res);
  },

  async getDeliverables(projectId: string): Promise<{ deliverables: any[] }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/deliverables`, {
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  async createDeliverable(projectId: string, data: any): Promise<{ success: boolean; id: string }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/deliverables`, {
      method: 'POST',
      headers: getHeaders(true),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async updateDeliverable(projectId: string, id: string, data: any): Promise<{ success: boolean }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/deliverables/${id}`, {
      method: 'PUT',
      headers: getHeaders(true),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async deleteDeliverable(projectId: string, id: string): Promise<{ success: boolean }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/deliverables/${id}`, {
      method: 'DELETE',
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  async getSubmissions(projectId: string): Promise<{ submissions: any[] }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/submissions`, {
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  async createSubmission(projectId: string, data: any): Promise<{ success: boolean; id: string }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/submissions`, {
      method: 'POST',
      headers: getHeaders(true),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async updateSubmission(projectId: string, id: string, data: any): Promise<{ success: boolean }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/submissions/${id}`, {
      method: 'PUT',
      headers: getHeaders(true),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async deleteSubmission(projectId: string, id: string): Promise<{ success: boolean }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/submissions/${id}`, {
      method: 'DELETE',
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  async getEvaluation(projectId: string): Promise<{ evaluation: any }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/evaluations`, {
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  async saveEvaluation(projectId: string, data: any): Promise<{ success: boolean }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/evaluations`, {
      method: 'POST',
      headers: getHeaders(true),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  // Project Members
  async getProjectMembers(projectId: string): Promise<{ members: ProjectMember[] }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/members`, {
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  async inviteMember(projectId: string, user_id: string, role: string, contribution_area: string, project_role?: string, contribution?: string): Promise<{ success: boolean; memberId: string }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/members/invite`, {
      method: 'POST',
      headers: getHeaders(true),
      body: JSON.stringify({ user_id, role, contribution_area, project_role, contribution }),
    });
    return handleResponse(res);
  },

  async updateMember(projectId: string, memberId: string, data: Partial<ProjectMember>): Promise<{ member: ProjectMember }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/members/${memberId}`, {
      method: 'PUT',
      headers: getHeaders(true),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async archiveMember(projectId: string, memberId: string): Promise<{ success: boolean; creditPreserved: boolean }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/members/${memberId}`, {
      method: 'DELETE',
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  async removeMember(projectId: string, memberId: string): Promise<{ success: boolean; creditPreserved: boolean }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/members/${memberId}`, {
      method: 'DELETE',
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  // Workspaces
  async getWorkspaces(): Promise<{ workspaces: Workspace[] }> {
    const res = await fetch(`${API_BASE}/workspaces`, {
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  async createWorkspace(data: { name: string; description?: string; pin?: string }): Promise<{ workspace: Workspace }> {
    const res = await fetch(`${API_BASE}/workspaces`, {
      method: 'POST',
      headers: getHeaders(true),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async getWorkspace(id: string): Promise<{ workspace: Workspace; members: WorkspaceMember[]; userRole: string }> {
    const res = await fetch(`${API_BASE}/workspaces/${id}`, {
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  async updateWorkspace(id: string, data: Partial<Workspace>): Promise<{ workspace: Workspace }> {
    const res = await fetch(`${API_BASE}/workspaces/${id}`, {
      method: 'PUT',
      headers: getHeaders(true),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async setWorkspaceLock(id: string, data: { action: 'set' | 'remove' | 'change'; current_pin?: string; new_pin?: string }): Promise<{ success: boolean; is_locked: boolean; message: string }> {
    const res = await fetch(`${API_BASE}/workspaces/${id}/lock`, {
      method: 'PUT',
      headers: getHeaders(true),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async unlockWorkspace(id: string, pin: string): Promise<{ success: boolean; message: string }> {
    const res = await fetch(`${API_BASE}/workspaces/${id}/unlock`, {
      method: 'POST',
      headers: getHeaders(true),
      body: JSON.stringify({ pin }),
    });
    return handleResponse(res);
  },

  async recoverWorkspacePin(id: string, account_password: string, new_pin: string): Promise<{ success: boolean; message: string }> {
    const res = await fetch(`${API_BASE}/workspaces/${id}/recover-pin`, {
      method: 'POST',
      headers: getHeaders(true),
      body: JSON.stringify({ account_password, new_pin }),
    });
    return handleResponse(res);
  },

  async setSensitiveLock(id: string, data: { enabled: boolean; pin?: string; current_pin?: string }): Promise<{ success: boolean; sensitive_lock_enabled: boolean; message: string }> {
    const res = await fetch(`${API_BASE}/workspaces/${id}/sensitive-lock`, {
      method: 'PUT',
      headers: getHeaders(true),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async unlockSensitive(id: string, pin: string): Promise<{ success: boolean; message: string }> {
    const res = await fetch(`${API_BASE}/workspaces/${id}/unlock-sensitive`, {
      method: 'POST',
      headers: getHeaders(true),
      body: JSON.stringify({ pin }),
    });
    return handleResponse(res);
  },

  // Workspace Home Summary
  async getWorkspaceSummary(projectId: string): Promise<{
    urgentTasks: WorkspaceTask[];
    recentActivity: { text: string; time: string }[];
    toolCounts: Record<string, number>;
  }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/summary`, {
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  // 01. BUILD
  async getTasks(projectId: string): Promise<{ tasks: WorkspaceTask[] }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/tasks`, {
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  async createTask(projectId: string, data: Partial<WorkspaceTask>): Promise<{ task: WorkspaceTask }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/tasks`, {
      method: 'POST',
      headers: getHeaders(true),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async updateTask(projectId: string, id: string, data: Partial<WorkspaceTask>): Promise<{ task: WorkspaceTask }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/tasks/${id}`, {
      method: 'PUT',
      headers: getHeaders(true),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async deleteTask(projectId: string, id: string): Promise<{ success: boolean }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/tasks/${id}`, {
      method: 'DELETE',
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  // 03. CAPTURE
  async getCaptures(projectId: string): Promise<{ captures: CaptureItem[] }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/captures`, {
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  async createCapture(projectId: string, data: Partial<CaptureItem>): Promise<{ capture: CaptureItem }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/captures`, {
      method: 'POST',
      headers: getHeaders(true),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async updateCapture(projectId: string, id: string, data: Partial<CaptureItem>): Promise<{ capture: CaptureItem }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/captures/${id}`, {
      method: 'PUT',
      headers: getHeaders(true),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async deleteCapture(projectId: string, id: string): Promise<{ success: boolean }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/captures/${id}`, {
      method: 'DELETE',
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  async convertCapture(projectId: string, id: string, targetType: 'task' | 'asset' | 'milestone' | 'note', title?: string): Promise<{ success: boolean; converted_to: string; record: any }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/captures/${id}/convert`, {
      method: 'POST',
      headers: getHeaders(true),
      body: JSON.stringify({ targetType, title }),
    });
    return handleResponse(res);
  },

  // 04. STUDIO
  async getStudioAssets(projectId: string): Promise<{ assets: StudioAsset[] }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/studio`, {
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  async createStudioAsset(projectId: string, data: Partial<StudioAsset>): Promise<{ asset: StudioAsset }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/studio`, {
      method: 'POST',
      headers: getHeaders(true),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async updateStudioAsset(projectId: string, id: string, data: Partial<StudioAsset>): Promise<{ asset: StudioAsset }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/studio/${id}`, {
      method: 'PUT',
      headers: getHeaders(true),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async deleteStudioAsset(projectId: string, id: string): Promise<{ success: boolean }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/studio/${id}`, {
      method: 'DELETE',
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  // 05. MILESTONES
  async getMilestones(projectId: string): Promise<{ milestones: Milestone[] }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/milestones`, {
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  async createMilestone(projectId: string, data: Partial<Milestone>): Promise<{ milestone: Milestone }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/milestones`, {
      method: 'POST',
      headers: getHeaders(true),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async updateMilestone(projectId: string, id: string, data: Partial<Milestone>): Promise<{ milestone: Milestone }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/milestones/${id}`, {
      method: 'PUT',
      headers: getHeaders(true),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async deleteMilestone(projectId: string, id: string): Promise<{ success: boolean }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/milestones/${id}`, {
      method: 'DELETE',
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  // 06. MEMORY
  async getMemories(projectId: string): Promise<{ memories: ProjectMemoryItem[] }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/memory`, {
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  async createMemory(projectId: string, data: Partial<ProjectMemoryItem>): Promise<{ memory: ProjectMemoryItem }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/memory`, {
      method: 'POST',
      headers: getHeaders(true),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async updateMemory(projectId: string, id: string, data: Partial<ProjectMemoryItem>): Promise<{ memory: ProjectMemoryItem }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/memory/${id}`, {
      method: 'PUT',
      headers: getHeaders(true),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async deleteMemory(projectId: string, id: string): Promise<{ success: boolean }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/memory/${id}`, {
      method: 'DELETE',
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  // 07. DECISIONS
  async getDecisions(projectId: string): Promise<{ decisions: DecisionItem[] }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/decisions`, {
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  async createDecision(projectId: string, data: Partial<DecisionItem>): Promise<{ decision: DecisionItem }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/decisions`, {
      method: 'POST',
      headers: getHeaders(true),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async deleteDecision(projectId: string, id: string): Promise<{ success: boolean }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/decisions/${id}`, {
      method: 'DELETE',
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  // 08. RIGHTS
  async getRights(projectId: string): Promise<{ rights: RightRecord[]; totalPercentage: number; disclaimer: string }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/rights`, {
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  async createRight(projectId: string, data: Partial<RightRecord>): Promise<{ right: RightRecord }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/rights`, {
      method: 'POST',
      headers: getHeaders(true),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async updateRight(projectId: string, id: string, data: Partial<RightRecord>): Promise<{ right: RightRecord }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/rights/${id}`, {
      method: 'PUT',
      headers: getHeaders(true),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async getRightsHistory(projectId: string): Promise<{ history: RightsHistoryItem[] }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/rights/history`, {
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  async deleteRight(projectId: string, id: string): Promise<{ success: boolean }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/rights/${id}`, {
      method: 'DELETE',
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  // IP SLIP SHEETS & TIME-STAMPED IP PROTECTION
  async getSlipSheets(projectId: string): Promise<{ slip_sheets: IpSlipSheet[] }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/slip-sheets`, {
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  async createSlipSheet(projectId: string, data: Partial<IpSlipSheet>): Promise<{ slip_sheet: IpSlipSheet }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/slip-sheets`, {
      method: 'POST',
      headers: getHeaders(true),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async stampRightsSlipSheet(projectId: string, rightId: string): Promise<{ slip_sheet: IpSlipSheet; message?: string }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/slip-sheets/stamp-rights/${rightId}`, {
      method: 'POST',
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  async stampStudioSlipSheet(projectId: string, type: 'daw' | 'asset', itemId: string): Promise<{ slip_sheet: IpSlipSheet }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/slip-sheets/stamp-studio/${type}/${itemId}`, {
      method: 'POST',
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  async verifySlipSheet(serialOrHash: string): Promise<{ verified: boolean; record?: any; message?: string }> {
    const res = await fetch(`${API_BASE}/workspace/verify-slip-sheet/${encodeURIComponent(serialOrHash)}`);
    return handleResponse(res);
  },

  async deleteSlipSheet(projectId: string, id: string): Promise<{ success: boolean }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/slip-sheets/${id}`, {
      method: 'DELETE',
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  // 09. AGREEMENTS
  async getAgreements(projectId: string): Promise<{ agreements: AgreementItem[]; disclaimer: string }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/agreements`, {
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  async createAgreement(projectId: string, data: Partial<AgreementItem>): Promise<{ agreement: AgreementItem }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/agreements`, {
      method: 'POST',
      headers: getHeaders(true),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async updateAgreement(projectId: string, id: string, data: Partial<AgreementItem>): Promise<{ agreement: AgreementItem }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/agreements/${id}`, {
      method: 'PUT',
      headers: getHeaders(true),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async signAgreement(projectId: string, id: string): Promise<{ success: boolean; signed_by: any[]; status: string }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/agreements/${id}/sign`, {
      method: 'PUT',
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  async deleteAgreement(projectId: string, id: string): Promise<{ success: boolean }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/agreements/${id}`, {
      method: 'DELETE',
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  // 08. MONEY & WATERFALL
  async getMoney(projectId: string): Promise<{
    summary: MoneySummary;
    transactions: FinancialTransaction[];
    waterfall?: WaterfallReport;
    recoupment?: { totalRecoupable: number; totalRecouped: number; remainingToRecoup: number };
  }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/money`, {
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  async createTransaction(projectId: string, data: Partial<FinancialTransaction>): Promise<{ transaction: FinancialTransaction }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/money`, {
      method: 'POST',
      headers: getHeaders(true),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async updateTransaction(projectId: string, id: string, data: Partial<FinancialTransaction>): Promise<{ transaction: FinancialTransaction }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/money/${id}`, {
      method: 'PUT',
      headers: getHeaders(true),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async approveTransaction(projectId: string, id: string): Promise<{ transaction: FinancialTransaction }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/money/${id}/approve`, {
      method: 'PUT',
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  async deleteTransaction(projectId: string, id: string): Promise<{ success: boolean }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/money/${id}`, {
      method: 'DELETE',
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  // 11. OUTCOME
  async getOutcomes(projectId: string): Promise<{ outcomes: OutcomeItem[] }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/outcomes`, {
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  async createOutcome(projectId: string, data: Partial<OutcomeItem>): Promise<{ outcome: OutcomeItem }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/outcomes`, {
      method: 'POST',
      headers: getHeaders(true),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async updateOutcome(projectId: string, id: string, data: Partial<OutcomeItem>): Promise<{ outcome: OutcomeItem }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/outcomes/${id}`, {
      method: 'PUT',
      headers: getHeaders(true),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async deleteOutcome(projectId: string, id: string): Promise<{ success: boolean }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/outcomes/${id}`, {
      method: 'DELETE',
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  // 09. DISTRIBUTION
  async getDistribution(projectId: string): Promise<{ distribution: DistributionRecord[] }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/distribution`, {
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  async createDistribution(projectId: string, data: Partial<DistributionRecord>): Promise<{ record: DistributionRecord }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/distribution`, {
      method: 'POST',
      headers: getHeaders(true),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async updateDistribution(projectId: string, id: string, data: Partial<DistributionRecord>): Promise<{ record: DistributionRecord }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/distribution/${id}`, {
      method: 'PUT',
      headers: getHeaders(true),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async approveDistribution(projectId: string, id: string): Promise<{ record: DistributionRecord }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/distribution/${id}/approve`, {
      method: 'PUT',
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  async submitToWindervale(projectId: string, data: {
    title: string;
    program: string;
    format_details?: string;
    notes?: string;
    external_url?: string;
    target_date?: string;
  }): Promise<{ record: DistributionRecord }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/distribution/submit-windervale`, {
      method: 'POST',
      headers: getHeaders(true),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async deleteDistribution(projectId: string, id: string): Promise<{ success: boolean }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/distribution/${id}`, {
      method: 'DELETE',
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  // CROSS-PROJECT PENDING ACTIONS
  async getPendingActions(projectId: string): Promise<{ pendingActions: PendingActionItem[] }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/pending-actions`, {
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  // 10. CREDITS
  async getCredits(projectId: string): Promise<{ credits: CreditItem[] }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/credits`, {
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  async createCredit(projectId: string, data: Partial<CreditItem>): Promise<{ credit: CreditItem }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/credits`, {
      method: 'POST',
      headers: getHeaders(true),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async updateCredit(projectId: string, id: string, data: Partial<CreditItem>): Promise<{ credit: CreditItem }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/credits/${id}`, {
      method: 'PUT',
      headers: getHeaders(true),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async syncCrewCredits(projectId: string): Promise<{ success: boolean; addedCount: number; credits: CreditItem[] }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/credits/sync-crew`, {
      method: 'POST',
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  async deleteCredit(projectId: string, id: string): Promise<{ success: boolean }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/credits/${id}`, {
      method: 'DELETE',
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  // Workspace Cross-Module Search & Activity
  async searchWorkspace(projectId: string, query: string): Promise<{ query: string; totalMatches: number; results: WorkspaceSearchResult[] }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/search?q=${encodeURIComponent(query)}`, {
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  async getWorkspaceActivity(projectId: string): Promise<{ activity: WorkspaceActivityItem[] }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/activity`, {
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  // Library
  async getArticles(category?: string, search?: string): Promise<{ articles: LibraryArticle[] }> {
    const query = new URLSearchParams();
    if (category) query.append('category', category);
    if (search) query.append('search', search);
    const res = await fetch(`${API_BASE}/library?${query.toString()}`);
    return handleResponse(res);
  },

  async getArticle(id: string): Promise<{ article: LibraryArticle }> {
    const res = await fetch(`${API_BASE}/library/${id}`);
    return handleResponse(res);
  },

  async createArticle(data: Partial<LibraryArticle>): Promise<{ article: LibraryArticle }> {
    const res = await fetch(`${API_BASE}/library`, {
      method: 'POST',
      headers: getHeaders(true),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  // Fund
  async getGrants(): Promise<{ grants: FundGrant[] }> {
    const res = await fetch(`${API_BASE}/fund/grants`);
    return handleResponse(res);
  },

  async applyGrant(data: { grant_id: string; project_id: string; proposal: string; requested_amount: number }): Promise<{ success: boolean; applicationId: string }> {
    const res = await fetch(`${API_BASE}/fund/apply`, {
      method: 'POST',
      headers: getHeaders(true),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async getFundApplications(): Promise<{ applications: any[] }> {
    const res = await fetch(`${API_BASE}/fund/applications`, {
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  // Notifications
  async getNotifications(): Promise<{ notifications: NotificationItem[] }> {
    const res = await fetch(`${API_BASE}/notifications`, {
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  async markNotificationRead(id: string): Promise<{ success: boolean }> {
    const res = await fetch(`${API_BASE}/notifications/${id}/read`, {
      method: 'PUT',
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  // Search
  async searchAll(query: string): Promise<{
    creatives: any[];
    projects: any[];
    library: any[];
    fund: any[];
  }> {
    const res = await fetch(`${API_BASE}/search?q=${encodeURIComponent(query)}`);
    return handleResponse(res);
  },

  // Admin Curation
  async verifyAdminKey(adminKey: string): Promise<{ valid: boolean; adminKey?: string; error?: string }> {
    const res = await fetch(`${API_BASE}/admin/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ adminKey }),
    });
    return handleResponse(res);
  },

  async changeAdminPasskey(currentPasskey: string, newPasskey: string): Promise<{ success: boolean; message: string }> {
    const adminKey = sessionStorage.getItem('windervale_admin_key') || '';
    const res = await fetch(`${API_BASE}/admin/change-passkey`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-admin-key': adminKey,
      },
      body: JSON.stringify({ currentPasskey, newPasskey }),
    });
    return handleResponse(res);
  },

  async getApplications(status: string = 'all', search: string = ''): Promise<{ applications: any[] }> {
    const adminKey = sessionStorage.getItem('windervale_admin_key') || '';
    const params = new URLSearchParams();
    if (status) params.append('status', status);
    if (search) params.append('search', search);

    const res = await fetch(`${API_BASE}/admin/applications?${params.toString()}`, {
      headers: {
        'Content-Type': 'application/json',
        'x-admin-key': adminKey,
      },
    });
    return handleResponse(res);
  },

  async getAdminStats(): Promise<{ stats: { total_applications: number; pending: number; approved: number; rejected: number; total_projects: number } }> {
    const adminKey = sessionStorage.getItem('windervale_admin_key') || '';
    const res = await fetch(`${API_BASE}/admin/stats`, {
      headers: {
        'Content-Type': 'application/json',
        'x-admin-key': adminKey,
      },
    });
    return handleResponse(res);
  },

  async exportApplicationsCsv(): Promise<Blob> {
    const adminKey = sessionStorage.getItem('windervale_admin_key') || '';
    const res = await fetch(`${API_BASE}/admin/export`, {
      headers: {
        'x-admin-key': adminKey,
      },
    });
    if (!res.ok) {
      throw new Error('Failed to export applications');
    }
    return res.blob();
  },

  async getPendingUsers(): Promise<{ pending: Profile[] }> {
    const adminKey = sessionStorage.getItem('windervale_admin_key') || '';
    const res = await fetch(`${API_BASE}/admin/pending-users`, {
      headers: {
        'Content-Type': 'application/json',
        'x-admin-key': adminKey,
      },
    });
    return handleResponse(res);
  },

  async approveUser(userId: string): Promise<{ success: boolean; message: string }> {
    const adminKey = sessionStorage.getItem('windervale_admin_key') || '';
    const res = await fetch(`${API_BASE}/admin/approve-user`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-admin-key': adminKey,
      },
      body: JSON.stringify({ userId }),
    });
    return handleResponse(res);
  },

  async verifyAdminEmail(userId: string, verified: boolean = true): Promise<{ success: boolean; email_verified: number }> {
    const adminKey = sessionStorage.getItem('windervale_admin_key') || '';
    const res = await fetch(`${API_BASE}/admin/verify-email`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-admin-key': adminKey,
      },
      body: JSON.stringify({ userId, verified }),
    });
    return handleResponse(res);
  },

  async rejectUser(userId: string, reason?: string): Promise<{ success: boolean; message: string }> {
    const adminKey = sessionStorage.getItem('windervale_admin_key') || '';
    const res = await fetch(`${API_BASE}/admin/reject-user`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-admin-key': adminKey,
      },
      body: JSON.stringify({ userId, reason }),
    });
    return handleResponse(res);
  },

  async deleteAdminUser(userId: string): Promise<{ success: boolean; message: string }> {
    const adminKey = sessionStorage.getItem('windervale_admin_key') || '';
    const res = await fetch(`${API_BASE}/admin/users/${encodeURIComponent(userId)}`, {
      method: 'DELETE',
      headers: {
        'x-admin-key': adminKey,
      },
    });
    return handleResponse(res);
  },

  async generateAdminResetCode(userId: string): Promise<{ success: boolean; reset_code: string; expires_at: string; email: string; name: string; email_sent?: boolean }> {
    const adminKey = sessionStorage.getItem('windervale_admin_key') || '';
    const res = await fetch(`${API_BASE}/admin/generate-reset-code`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-admin-key': adminKey,
      },
      body: JSON.stringify({ userId }),
    });
    return handleResponse(res);
  },

  async fetchProtectedAdminDocument(url: string): Promise<string> {
    if (!url || url.startsWith('data:') || url.startsWith('blob:')) return url;
    const adminKey = sessionStorage.getItem('windervale_admin_key') || '';
    const res = await fetch(url, {
      headers: {
        'x-admin-key': adminKey,
      },
    });
    if (!res.ok) {
      throw new Error('Failed to load protected identity document');
    }
    const blob = await res.blob();
    return URL.createObjectURL(blob);
  },

  // Safety, Blocking & Reporting
  async blockUser(userId: string): Promise<{ success: boolean; message: string }> {
    const res = await fetch(`${API_BASE}/users/${userId}/block`, {
      method: 'POST',
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  async unblockUser(userId: string): Promise<{ success: boolean; message: string }> {
    const res = await fetch(`${API_BASE}/users/${userId}/unblock`, {
      method: 'POST',
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  async getBlockedUsers(): Promise<{ blocked: any[] }> {
    const res = await fetch(`${API_BASE}/users/blocked`, {
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  async reportUser(userId: string, reason: string, details?: string): Promise<{ success: boolean; message: string }> {
    const res = await fetch(`${API_BASE}/users/${userId}/report`, {
      method: 'POST',
      headers: getHeaders(true),
      body: JSON.stringify({ reason, details }),
    });
    return handleResponse(res);
  },

  // Project Discussions
  async getProjectDiscussions(projectId: string): Promise<{ discussions: any[] }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/discussions`, {
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  async createProjectDiscussion(
    projectId: string,
    data: { title?: string; content: string; category?: string; parent_id?: string; pinned?: number }
  ): Promise<{ discussion: any }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/discussions`, {
      method: 'POST',
      headers: getHeaders(true),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async deleteProjectDiscussion(projectId: string, discussionId: string): Promise<{ success: boolean; message: string }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/discussions/${discussionId}`, {
      method: 'DELETE',
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  // Custom Workspace (Docs, Files, Practice Notes, Checklists)
  async getCustomWorkspaceItems(projectId: string): Promise<{ items: any[] }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/custom-workspace`, {
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  async createCustomWorkspaceItem(
    projectId: string,
    data: {
      item_type: 'doc' | 'file' | 'practice_note' | 'checklist';
      title: string;
      content?: string;
      file_url?: string;
      file_type?: string;
      file_size?: number;
      tags?: string[];
      color?: string;
      is_pinned?: boolean;
    }
  ): Promise<{ item: any }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/custom-workspace`, {
      method: 'POST',
      headers: getHeaders(true),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async updateCustomWorkspaceItem(
    projectId: string,
    id: string,
    data: Partial<{
      title: string;
      content: string;
      file_url: string;
      file_type: string;
      file_size: number;
      tags: string[];
      color: string;
      is_pinned: boolean;
    }>
  ): Promise<{ item: any }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/custom-workspace/${id}`, {
      method: 'PUT',
      headers: getHeaders(true),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async deleteCustomWorkspaceItem(projectId: string, id: string): Promise<{ success: boolean; message: string }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/custom-workspace/${id}`, {
      method: 'DELETE',
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  // Studio DAW & Creative Suite Projects
  async getStudioDawSessions(projectId: string): Promise<{ sessions: any[] }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/studio/daw-sessions`, {
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },

  async createStudioDawSession(projectId: string, data: any): Promise<{ session: any }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/studio/daw-sessions`, {
      method: 'POST',
      headers: getHeaders(true),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async updateStudioDawSession(projectId: string, id: string, data: any): Promise<{ session: any }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/studio/daw-sessions/${id}`, {
      method: 'PUT',
      headers: getHeaders(true),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async deleteStudioDawSession(projectId: string, id: string): Promise<{ success: boolean; message: string }> {
    const res = await fetch(`${API_BASE}/projects/${projectId}/workspace/studio/daw-sessions/${id}`, {
      method: 'DELETE',
      headers: getHeaders(true),
    });
    return handleResponse(res);
  },
};
