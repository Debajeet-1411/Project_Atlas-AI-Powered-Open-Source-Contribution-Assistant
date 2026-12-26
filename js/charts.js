/* ============================================================
   Project-Atlas — Canvas Charts (sparklines, activity charts)
   ============================================================ */

const Charts = (() => {

  function drawSparkline(canvas, data, color = '#00c896', fill = true) {
    if (!canvas || !data || data.length < 2) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width, h = canvas.height;
    const max = Math.max(...data, 1);
    const min = Math.min(...data);
    const range = max - min || 1;
    const pad = 2;

    ctx.clearRect(0, 0, w, h);

    const points = data.map((v, i) => ({
      x: pad + (i / (data.length - 1)) * (w - pad * 2),
      y: h - pad - ((v - min) / range) * (h - pad * 2)
    }));

    // Fill area
    if (fill) {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, color + '40');
      grad.addColorStop(1, color + '00');
      ctx.beginPath();
      ctx.moveTo(points[0].x, h);
      points.forEach(p => ctx.lineTo(p.x, p.y));
      ctx.lineTo(points[points.length - 1].x, h);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();
    }

    // Line
    ctx.beginPath();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    points.forEach((p, i) => i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
    ctx.stroke();
  }

  function drawBarChart(canvas, data, labels, color = '#00c896') {
    if (!canvas || !data || data.length === 0) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width, h = canvas.height;
    const max = Math.max(...data, 1);
    const barW = Math.floor((w - 20) / data.length) - 3;
    const pad = 10;

    ctx.clearRect(0, 0, w, h);

    data.forEach((v, i) => {
      const barH = ((v / max) * (h - pad - 20));
      const x = pad + i * (barW + 3);
      const y = h - 20 - barH;

      // Bar
      const grad = ctx.createLinearGradient(0, y, 0, h - 20);
      grad.addColorStop(0, color);
      grad.addColorStop(1, color + '40');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(x, y, barW, barH, 2) : ctx.rect(x, y, barW, barH);
      ctx.fill();

      // Label
      if (labels && labels[i]) {
        ctx.fillStyle = '#546480';
        ctx.font = '9px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(labels[i].slice(0, 4), x + barW / 2, h - 6);
      }
    });
  }

  function drawDonut(canvas, data, colors) {
    if (!canvas || !data || data.length === 0) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width, h = canvas.height;
    const cx = w / 2, cy = h / 2;
    const outerR = Math.min(w, h) / 2 - 4;
    const innerR = outerR * 0.6;
    const total = data.reduce((a, b) => a + b, 0) || 1;

    ctx.clearRect(0, 0, w, h);

    let angle = -Math.PI / 2;
    data.forEach((v, i) => {
      const slice = (v / total) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(cx, cy, outerR, angle, angle + slice);
      ctx.arc(cx, cy, innerR, angle + slice, angle, true);
      ctx.closePath();
      ctx.fillStyle = colors[i] || '#6b7fa3';
      ctx.fill();
      angle += slice;
    });

    // Inner glow
    const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, innerR);
    grad.addColorStop(0, '#0d142440');
    grad.addColorStop(1, '#0d1424');
    ctx.beginPath();
    ctx.arc(cx, cy, innerR - 1, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();
  }

  function drawActivityChart(canvas, weeklyData) {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width, h = canvas.height;

    // Use last 30 weeks, extract commit totals
    const points = weeklyData.slice(-30).map(w => w.total || 0);
    if (points.length < 2) {
      // Draw empty state
      ctx.clearRect(0, 0, w, h);
      ctx.strokeStyle = '#1e2d4a';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2);
      ctx.stroke();
      return;
    }

    drawSparkline(canvas, points, '#00c896', true);

    // Draw day labels
    ctx.fillStyle = '#546480';
    ctx.font = '9px Inter, sans-serif';
    ctx.textAlign = 'center';
    const dayLabels = ['', 'Week 5', '', 'Week 10', '', 'Week 15', '', 'Week 20', '', 'Week 25', '', 'Now'];
    dayLabels.forEach((label, i) => {
      if (!label) return;
      const x = (i / (dayLabels.length - 1)) * w;
      ctx.fillText(label, x, h - 2);
    });
  }

  // Generate sparkline data from star/fork counts (simulated trend)
  function fakeSparkline(current, points = 10) {
    const arr = [];
    let v = Math.max(current * 0.7, 1);
    const step = (current - v) / points;
    for (let i = 0; i < points; i++) {
      arr.push(Math.round(v + (Math.random() - 0.3) * step * 2));
      v += step;
    }
    arr.push(current);
    return arr;
  }

  return { drawSparkline, drawBarChart, drawDonut, drawActivityChart, fakeSparkline };
})();
