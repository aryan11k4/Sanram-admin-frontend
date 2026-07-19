/** Returns a small inline spinner element (e.g. for buttons). */
export function createSpinner(size = 'md') {
  const el = document.createElement('span');
  el.className = `spinner${size === 'lg' ? ' spinner--lg' : ''}`;
  return el;
}

/** Returns a full-width centered loading block (e.g. for table/page loading). */
export function createLoadingState(size = 'lg') {
  const wrap = document.createElement('div');
  wrap.className = 'loading-state';
  wrap.appendChild(createSpinner(size));
  return wrap;
}
