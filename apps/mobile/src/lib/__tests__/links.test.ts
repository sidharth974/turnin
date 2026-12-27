import { routeForRef } from '@/lib/links';

describe('routeForRef', () => {
  it('maps entity types to detail routes', () => {
    expect(routeForRef({ type: 'assignment', id: 'a1' })).toEqual({ pathname: '/assignment/[id]', params: { id: 'a1' } });
    expect(routeForRef({ type: 'doubt', id: 'd1' })).toEqual({ pathname: '/doubt/[id]', params: { id: 'd1' } });
    expect(routeForRef({ type: 'submission', id: 's1' })).toEqual({ pathname: '/submission/[id]', params: { id: 's1' } });
    expect(routeForRef({ type: 'group', id: 'g1' })).toEqual({ pathname: '/group/[id]', params: { id: 'g1' } });
  });
  it('maps regrade and recap refs', () => {
    expect(routeForRef({ type: 'regrade', id: 'r1' })).toEqual({ pathname: '/regrades' });
    expect(routeForRef({ type: 'weekly_recap' })).toEqual({ pathname: '/weekly-recap' });
    expect(routeForRef({ type: 'group_post', id: 'p1', group_id: 'g1' })).toEqual({ pathname: '/group/[id]', params: { id: 'g1' } });
  });
  it('uses the course for course-level refs', () => {
    expect(routeForRef({ type: 'post', id: 'p1', course_id: 'c1' })).toEqual({ pathname: '/course/[id]', params: { id: 'c1' } });
    expect(routeForRef({ type: 'course', id: 'c2' })).toEqual({ pathname: '/course/[id]', params: { id: 'c2' } });
  });
  it('returns null when there is nothing to open', () => {
    expect(routeForRef(null)).toBeNull();
    expect(routeForRef({ type: 'weird', id: 'x' })).toBeNull();
    expect(routeForRef({ type: 'assignment' })).toBeNull();
  });
});
