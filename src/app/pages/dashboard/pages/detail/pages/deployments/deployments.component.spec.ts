import { HttpDownloadProgressEvent, HttpEventType, provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  TestRequest,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { MessageService } from 'primeng/api';
import { environment } from '../../../../../../../environments/environment';
import { AppManagerService } from '../../services/app/app.manager';
import { DeploymentsComponent } from './deployments.component';
import { DeploymentsDetailComponent } from './pages/detail/deployments-detail.component';

describe('DeploymentsComponent', () => {
  let router: RouterTestingHarness;
  let http: HttpTestingController;
  const path = '/apps/demo/deployments';
  const app = `${environment.apiUrl}/apps/demo`;
  const base = `${app}/deployments`;
  const run = {
    id: 'one',
    image: 'example:latest',
    buildId: null,
    manual: true,
    createdAt: '2026-12-22T12:00:00Z',
    finishedAt: null,
    status: 'DEPLOYING',
  };

  function stream(request: TestRequest) {
    let partialText = '';
    return (data: unknown) => {
      partialText += `data: ${JSON.stringify(data)}\n\n`;
      const event: HttpDownloadProgressEvent = {
        type: HttpEventType.DownloadProgress,
        loaded: partialText.length,
        partialText,
      };
      request.event(event);
      router.detectChanges();
    };
  }

  function appState(status = 'stopped', builds: string[] = [], mode = 'REPOSITORY') {
    stream(http.expectOne(`${app}/realtime`))({ id: 'demo', mode, status });
    stream(http.expectOne(`${app}/deployment/logs/realtime`))(null);
    stream(http.expectOne(`${app}/builds/realtime`))(builds.map(status => ({ status })));
  }

  async function deploy(status: string, builds: string[], mode = 'REPOSITORY') {
    await router.navigateByUrl(path);
    appState(status, builds, mode);
    stream(http.expectOne(`${base}/realtime`))([]);
    const list = router.routeNativeElement!.querySelector('.deployments__content__list')!;
    expect(list.textContent?.trim()).toBe('Deploy now');
    list.querySelector('button')!.click();
  }

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        AppManagerService,
        MessageService,
        provideRouter([{
          path: 'apps/:appId',
          children: [
            { path: 'builds/:buildId', children: [] },
            {
              path: 'deployments',
              component: DeploymentsComponent,
              children: [
                { path: '', component: DeploymentsDetailComponent },
                { path: ':deploymentId', component: DeploymentsDetailComponent },
              ],
            },
          ],
        }]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    router = await RouterTestingHarness.create();
  });

  afterEach(() => http.verify());

  it('builds and opens the build page when no successful build exists', async () => {
    await deploy('running', ['FAILED']);
    http.expectOne({ method: 'POST', url: `${app}/builds` })
      .flush({ appId: 'demo', id: 'new' });
    await router.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/apps/demo/builds/new');
  });

  it('restarts a running app with a successful build', async () => {
    await deploy('running', ['SUCCESS']);
    http.expectNone(`${app}/start`);
    http.expectOne(`${app}/stop`).flush({ message: 'Stopped' });
    http.expectOne(`${app}/start`).flush({ message: 'Starting' });
  });

  it('starts a stopped app with a successful build', async () => {
    await deploy('stopped', ['SUCCESS']);
    http.expectOne(`${app}/start`).flush({ message: 'Starting' });
  });

  it('starts an image app without creating a build', async () => {
    await deploy('stopped', [], 'IMAGE');
    http.expectOne(`${app}/start`).flush({ message: 'Starting' });
  });

  it('waits for selection and replaces log snapshots', async () => {
    await router.navigateByUrl(path);
    appState();
    const history = stream(http.expectOne(`${base}/realtime`));
    history([]);
    expect(router.routeNativeElement?.querySelector('pre')?.textContent).toBe('No logs.');
    history([run]);
    http.expectNone(`${base}/one/realtime`);
    expect(router.routeNativeElement?.querySelector('pre')?.textContent).toBe('No logs.');
    router.routeNativeElement!.querySelector<HTMLButtonElement>(
      '.deployments__content__list > p-button > button'
    )!.click();
    await router.fixture.whenStable();
    router.detectChanges();
    const first = http.expectOne(`${base}/one/realtime`);
    const update = stream(first);
    update({ ...run, log: 'starting' });
    update({ ...run, status: 'SUCCESS', log: 'starting\n\x1b[32mdone\x1b[0m' });
    expect(router.routeNativeElement?.querySelector('pre')?.textContent)
      .toBe('starting\ndone');
    history([{ ...run, id: 'two' }, run]);
    expect(first.cancelled).toBeFalse();
    const buttons = router.routeNativeElement!.querySelectorAll<HTMLButtonElement>(
      '.deployments__content__list > p-button > button'
    );
    buttons[0].click();
    await router.fixture.whenStable();
    router.detectChanges();
    expect(TestBed.inject(Router).url).toBe(`${path}/two`);
    expect(first.cancelled).toBeTrue();
    http.expectOne(`${base}/two/realtime`);
    http.expectNone(`${base}/realtime`);
    expect(router.routeNativeElement?.querySelectorAll('.deployments__content__list__item').length).toBe(2);
  });

  it('keeps a deep link selected and recovers from missing runs', async () => {
    await router.navigateByUrl(`${path}/old`);
    appState();
    const history = stream(http.expectOne(`${base}/realtime`));
    history([run]);
    http.expectOne(`${base}/old/realtime`).flush('Missing', {
      status: 404,
      statusText: 'Not Found',
    });
    router.detectChanges();
    expect(router.routeNativeElement?.textContent).toContain('Couldn’t load this deployment');
    await router.navigateByUrl(`${path}/one`);
    stream(http.expectOne(`${base}/one/realtime`))({
      ...run, appId: 'demo', manual: false, buildId: 'build', log: 'failed', status: 'FAILED',
    });
    history([{ ...run, id: 'two' }, run]);
    expect(router.routeNativeElement?.querySelector('pre')?.textContent).toBe('failed');
    router.routeNativeElement!.querySelector<HTMLButtonElement>('.detail__follow button')!.click();
    await router.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/apps/demo/builds/build');
  });
});
