export interface LoginRequest {
  email: string;
  password: string;
}

export enum AccessMode {
  PUBLIC = 'PUBLIC',
  REQUEST = 'REQUEST',
}

export enum FundingCategory {
  NATIONAL = 'NATIONAL',
  EU = 'EU',
  OTHER = 'OTHER',
  INT_OTHER = 'INT_OTHER',
  FOUNDATION = 'FOUNDATION',
}

export type EuActionType = 'RIA' | 'IA' | 'CSA' | 'OTHER';
export type EuStageModel = 'SINGLE' | 'TWO';
export type ProjectFileRole = 'PROPOSAL_SINGLE' | 'PROPOSAL_STAGE1' | 'PROPOSAL_STAGE2';

export interface ProjectFileEntity {
  id: number;
  projectId: number;
  fileRole: string | null;
  originalFilename: string;
  mimeType: string;
  storagePath: string;
  sizeBytes: number;
  uploadedAt: string;
}

export interface UserDto {
  id: number | string;
  email: string;
  fullName: string;
  role: string | null;
  name?: string;
  notifyAccessRequestEmails?: boolean;
  deletedAt?: string | null;
}

export interface UpdateRoleRequest {
  role: 'ADMIN' | 'USER';
}

export interface UpdateUserProfileRequest {
  fullName?: string;
  email?: string;
  passwordHash?: string;
}

export type AccessRequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface AccessRequest {
  id?: number;
  projectId: number;
  requesterUserId: number;
  requesterName?: string | null;
  projectOwnerName?: string | null;
  reason: string;
  status?: AccessRequestStatus;
  createdAt?: string;
  resolvedAt?: string | null;
  decisionComment?: string | null;
  resolvedByUserId?: number | null;
  canResolve?: boolean;
}

export interface UserTermsAcceptance {
  id: number;
  userId: number;
  acceptedAt: string;
}

export interface FundingProgramDto {
  id: number;
  category: FundingCategory;
  name: string;
  url: string | null;
}

export interface Institution {
  id: number;
  name: string;
  country: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface Area {
  id: number;
  name: string;
  groupName: string;
}

export interface ProjectInstitution {
  institutionId: number;
  isCoordinator: boolean;
  budgetInstitution: number | null;
}

export interface ProjectDto {
  id?: number;
  ownerUserId?: number;
  title: string;
  abstractText: string | null;
  isConsortium: boolean;
  accessMode: AccessMode;
  requestYear: number;
  startDate?: string | null;
  isGranted: boolean;
  budgetOwner: number;
  budgetTotal: number | null;
  fundingProgramId: number | null;
  areaIds?: number[];
  areas?: Area[];
  authors?: string[];
  authorsText?: string | null;
  fundingProgram?: FundingProgramDto | null;
  euCallName?: string | null;
  euCallCode?: string | null;
  euTopicTitle?: string | null;
  euTopicCode?: string | null;
  euTopicUrl?: string | null;
  euActionType?: EuActionType | null;
  euActionTypeOther?: string | null;
  euStageModel?: EuStageModel | null;
  institutions?: ProjectInstitutionViewDto[];
  createdAt?: string;
  updatedAt?: string;
  deletedAt?: string | null;
}

export interface ProjectEntityRequest {
  id: number | null;
  ownerUserId: number | null;
  title: string;
  abstractText: string | null;
  isConsortium: boolean | null;
  accessMode: string | null;
  requestYear: number | null;
  startDate: string | null;
  isGranted: boolean | null;
  budgetOwner: number | null;
  budgetTotal: number | null;
  fundingProgramId: number | null;
  euCallName: string | null;
  euCallCode: string | null;
  euTopicTitle: string | null;
  euTopicCode: string | null;
  euTopicUrl: string | null;
  euActionType: string | null;
  euActionTypeOther: string | null;
  euStageModel: string | null;
  authorsText: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  deletedAt: string | null;
}

export interface ProjectInstitutionViewDto {
  institutionId: number;
  institutionName: string;
  institutionCountry: string | null;
  isCoordinator: boolean;
  budgetInstitution: number | null;
}


