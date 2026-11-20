import { Injectable } from '@angular/core';
import { distinctUntilChanged, filter, fromEvent, map, merge, Observable, shareReplay, skip, startWith } from 'rxjs';

/** Estado de la conexión según el navegador (eventos online/offline). */
@Injectable({ providedIn: 'root' })
export class ConexionService {
  readonly enLinea$: Observable<boolean> = merge(
    fromEvent(window, 'online').pipe(map(() => true)),
    fromEvent(window, 'offline').pipe(map(() => false)),
  ).pipe(
    startWith(navigator.onLine),
    distinctUntilChanged(),
    shareReplay({ bufferSize: 1, refCount: false }),
  );

  /** Emite cada vez que vuelve la conexión */
  readonly volvio$: Observable<void> = this.enLinea$.pipe(
    skip(1),
    filter((enLinea) => enLinea),
    map(() => undefined),
  );
}
