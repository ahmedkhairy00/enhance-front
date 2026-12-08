import { Observable, Subject, catchError, debounceTime, distinctUntilChanged, map, of, switchMap } from 'rxjs';

export interface QueryResult<R> {
  status: 'loading' | 'loaded' | 'error';
  filters: unknown;
  data?: R;
  error?: unknown;
}

export interface QueryStreamOptions {
  /** Milliseconds to wait for typing to settle. Dropdowns and other discrete picks should pass 0. */
  debounceMs?: number;
}

/**
 * The one way a filter triggers a request in this app.
 *
 * Every dropdown, custom filter, search box and pager feeds a QueryStream, and the stream uses switchMap,
 * so picking a new value cancels the request already in flight instead of letting it land after the newer
 * one and overwrite the screen with stale results. Screens never call the API for a filter on their own.
 */
export class QueryStream<T, R> {
  private readonly filters = new Subject<T>();
  private readonly results = new Subject<QueryResult<R>>();

  readonly stream$: Observable<QueryResult<R>>;

  constructor(private readonly load: (filters: T) => Observable<R>, options: QueryStreamOptions = {}) {
    this.stream$ = this.filters.pipe(
      debounceTime(options.debounceMs ?? 0),
      distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b)),
      switchMap(filters =>
        this.load(filters).pipe(
          map(data => ({ status: 'loaded', filters, data }) as QueryResult<R>),
          catchError(error => of({ status: 'error', filters, error } as QueryResult<R>))
        )
      )
    );
    this.stream$.subscribe(result => this.results.next(result));
  }

  /** Feed a new filter selection. The request in flight for the previous selection is cancelled. */
  select(filters: T): void {
    this.results.next({ status: 'loading', filters });
    this.filters.next(filters);
  }

  /** Latest state, for templates that prefer a signal. */
  get state(): Observable<QueryResult<R>> { return this.results.asObservable(); }
}
