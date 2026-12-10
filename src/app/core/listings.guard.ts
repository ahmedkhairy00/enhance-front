import { routeAccessGuard } from './route-access.guard';

/**
 * The unit console is one permission component, not a role: a workspace can grant `admin.listings` to a Manager and
 * that person runs the inventory without being an Admin. The route also requires `admin.properties`, so the guard asks
 * the API about this exact route rather than about one of the two keys.
 */
export const listingsGuard = routeAccessGuard('/api/admin/properties');
