'use strict';

const comparisonForm = document.querySelector('#public-comparison');
const comparisonResult = document.querySelector('#comparison-result');
const comparisonRecord = document.querySelector('#comparison-record');
const comparisonChart = document.querySelector('#comparison-chart');
const chartRows = ['earlier', 'later'].map(name => ({
  count: document.querySelector(`#chart-${name}-count`),
  bar: document.querySelector(`#chart-${name}-bar`),
}));

comparisonForm.addEventListener('input', () => {
  comparisonResult.textContent = '';
  comparisonRecord.hidden = true;
  comparisonChart.hidden = true;
  comparisonRecord.textContent = '';
});

comparisonForm.addEventListener('submit', event => {
  event.preventDefault();
  const values = new FormData(comparisonForm);
  const scope = values.get('scope').trim();
  const source = values.get('source').trim();
  const earlier = { observed_at: values.get('earlier-time').trim(), count: Number(values.get('earlier-count')) };
  const later = { observed_at: values.get('later-time').trim(), count: Number(values.get('later-count')) };
  const utc = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;
  const validPoint = point => {
    const time = Date.parse(point.observed_at);
    return utc.test(point.observed_at) && Number.isFinite(time)
      && new Date(time).toISOString() === point.observed_at.replace('Z', '.000Z')
      && Number.isSafeInteger(point.count) && point.count >= 0;
  };
  if (!scope || !source || !validPoint(earlier) || !validPoint(later)
      || Date.parse(earlier.observed_at) >= Date.parse(later.observed_at)) {
    comparisonResult.textContent = 'Enter a scope and source, two complete whole counts, and two distinct UTC observation times in chronological order.';
    return;
  }

  const change = later.count - earlier.count;
  const percent = earlier.count === 0 ? null : change / earlier.count * 100;
  const percentageLabel = percent === null ? 'Percentage unavailable because the baseline is zero.'
    : new Intl.NumberFormat(undefined, { maximumSignificantDigits: 4 }).format(percent) + '% change.';
  comparisonResult.textContent = `${change >= 0 ? '+' : ''}${change} net owners. ${percentageLabel} Based on your inputs.`;
  comparisonRecord.textContent = JSON.stringify({
    schema: 'radar.local-holder-comparison.v1',
    evidence_status: 'USER_SUPPLIED_UNVERIFIED',
    scope, source, earlier, later, net_owner_change: change, change_percent: percent,
  }, null, 2);
  const scale = Math.max(1, earlier.count, later.count);
  [earlier, later].forEach((point, index) => {
    chartRows[index].count.textContent = point.count.toLocaleString();
    chartRows[index].bar.setAttribute('width', String(300 * (point.count / scale)));
  });
  comparisonChart.hidden = false;
  comparisonRecord.hidden = false;
});
