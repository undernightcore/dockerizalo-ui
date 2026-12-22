import { Injectable, inject } from '@angular/core';
import { SseClient } from 'ngx-sse-client';
import { map } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  DeploymentInterface,
  DeploymentSummary,
} from '../../interfaces/deployment.interface';

@Injectable({ providedIn: 'root' })
export class DeploymentsService {
  #sse = inject(SseClient);

  getDeployments(appId: string) {
    return this.#stream<DeploymentSummary[]>(appId);
  }

  getDeployment(appId: string, deploymentId: string) {
    return this.#stream<DeploymentInterface>(appId, deploymentId);
  }

  #stream<T>(appId: string, deploymentId?: string) {
    const base = `${environment.apiUrl}/apps/${encodeURIComponent(appId)}/deployments`;
    const path = deploymentId ? `${base}/${encodeURIComponent(deploymentId)}` : base;
    return this.#sse
      .stream(`${path}/realtime`, { keepAlive: true, responseType: 'text' })
      .pipe(map((snapshot) => JSON.parse(snapshot) as T));
  }
}
