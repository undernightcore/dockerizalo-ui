import {
  Component,
  ElementRef,
  afterRenderEffect,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { catchError, map, of, startWith, switchMap } from 'rxjs';
import { DeploymentsService } from '../../../../../../../../services/deployments/deployments.service';
import { removeTerminalCodes } from '../../../../../../../../utils/terminal.utils';
import { DeploymentsComponent } from '../../deployments.component';

@Component({
  selector: 'app-deployments-detail',
  imports: [ButtonModule, CheckboxModule, FormsModule, RouterLink],
  templateUrl: './deployments-detail.component.html',
  styleUrl: './deployments-detail.component.scss',
})
export class DeploymentsDetailComponent {
  #service = inject(DeploymentsService);
  history = inject(DeploymentsComponent);
  private logs = viewChild<ElementRef<HTMLDivElement>>('logElement');
  follow = signal(true);

  #selection = computed(() => ({
    appId: this.history.appId(),
    id: this.history.selectedId(),
  }));

  deployment = toSignal(
    toObservable(this.#selection).pipe(
      switchMap(({ appId, id }) =>
        id
          ? this.#service.getDeployment(appId, id).pipe(
              map((run) => ({ ...run, log: removeTerminalCodes(run.log) })),
              startWith(undefined),
              catchError(() => of(null))
            )
          : of(undefined)
      )
    )
  );

  constructor() {
    afterRenderEffect(() => {
      const logs = this.logs()?.nativeElement;
      if (logs && this.follow() && this.deployment()) {
        logs.scrollTop = logs.scrollHeight;
      }
    });
  }
}
