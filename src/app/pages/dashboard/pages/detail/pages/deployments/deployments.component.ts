import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { SkeletonModule } from 'primeng/skeleton';
import { catchError, filter, finalize, map, of, startWith, switchMap } from 'rxjs';
import { DeploymentsService } from '../../../../../../services/deployments/deployments.service';
import { AppManagerService } from '../../services/app/app.manager';

@Component({
  selector: 'app-deployments',
  imports: [ButtonModule, DatePipe, RouterLink, RouterOutlet, SkeletonModule],
  templateUrl: './deployments.component.html',
  styleUrl: './deployments.component.scss',
})
export class DeploymentsComponent {
  #route = inject(ActivatedRoute);
  #service = inject(DeploymentsService);
  #router = inject(Router);
  #appManager = inject(AppManagerService);
  #toast = inject(MessageService);

  waiting = signal(false);
  building = toSignal(this.#appManager.isBuilding$);
  deploying = toSignal(this.#appManager.deployment$);
  selectedId = toSignal(
    this.#router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      startWith(null),
      map(() => this.#route.snapshot.firstChild?.paramMap.get('deploymentId'))
    )
  );
  #appParams = toSignal(this.#route.parent!.paramMap, { requireSync: true });
  appId = computed(() => this.#appParams().get('appId')!);
  severity = { DEPLOYING: 'warn', SUCCESS: 'success', FAILED: 'danger' } as const;

  deployments = toSignal(
    toObservable(this.appId).pipe(
      switchMap((appId) =>
        this.#service.getDeployments(appId).pipe(
          startWith(undefined),
          catchError(() => of(null))
        )
      )
    )
  );

  deploy() {
    this.waiting.set(true);
    this.#appManager.deployApp()
      .pipe(finalize(() => this.waiting.set(false)))
      .subscribe((response) => {
        if ('id' in response) {
          this.#router.navigate(['/apps', response.appId, 'builds', response.id]);
        } else {
          this.#toast.add({
            summary: 'Success',
            detail: response.message,
            severity: 'success',
          });
        }
      });
  }
}
