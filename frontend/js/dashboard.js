window.addEventListener('load', () => {
  const ce = document.getElementById('sc');
  if(ce){
    new Chart(ce, {
      type: 'line',
      data: {
        labels: ['Mon','Tue','Wed','Thu','Fri','Sat','Today'],
        datasets: [{
          label: 'Moisture %', data: [62,71,68,74,65,70,68],
          borderColor: '#1DB954', backgroundColor: 'rgba(29,185,84,.08)',
          borderWidth: 2, pointBackgroundColor: '#1DB954', pointRadius: 4,
          tension: .4, fill: true
        }]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { grid: { color: 'rgba(255,255,255,.04)' }, ticks: { color: '#6B9A7C', font: { size: 11 } } },
          y: { grid: { color: 'rgba(255,255,255,.04)' }, ticks: { color: '#6B9A7C', font: { size: 11 }, callback: v => v+'%' }, min: 40, max: 100 }
        }
      }
    });
  }

  // Personalize the dashboard if a demo session exists; otherwise show notice.
  const session = typeof kmGetSession === 'function' ? kmGetSession() : null;
  const notice = document.getElementById('loggedOutNotice');
  if(session && session.user){
    const g = document.getElementById('dbGreeting');
    const f = document.getElementById('dbField');
    if(g) g.textContent = `नमस्ते, ${session.user.fullName || 'Farmer'} 👋`;
    if(f) f.textContent = `Field: My Field • ${session.user.district || session.user.state || 'India'}`;
  } else if(notice){
    notice.style.display = 'block';
  }
});
