export interface DeploymentSummary {
  id: string;
  buildId: string | null;
  image: string;
  manual: boolean;
  status: 'DEPLOYING' | 'SUCCESS' | 'FAILED';
  createdAt: string;
  finishedAt: string | null;
}

export interface DeploymentInterface extends DeploymentSummary {
  appId: string;
  updatedAt: string;
  log: string;
}
