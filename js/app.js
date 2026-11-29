/* ========== VAZEDGAME — Professional Gaming Platform ========== */
(function(){
  const app = {
    currentPage: 'home',
    session: null,

    /* ---------- Init ---------- */
    init(){
      this.bindNav();
      this.bindGlobal();
      this.checkAuthState();
      this.renderGames();
      this.updateNav();
      this.show('home');
    },

    /* ---------- Authentication State ---------- */
    checkAuthState(){
      const accessToken = document.cookie.replace(/(^|; )supabase_access_token=([^;]*)/, (m, __, v) => v);
      const refreshToken = document.cookie.replace(/(^|; )supabase_refresh_token=([^;]*)/, (m, __, v) => v);

      if(accessToken && refreshToken){
        this.session = { accessToken, refreshToken, loggedIn: true };
        this.updateNav();
      } else {
        this.session = { loggedIn: false };
        this.updateNav();
      }
    },

    /* ---------- Navigation ---------- */
    bindNav() {
      document.getElementById('navActions').innerHTML = this.navHtml();
      document.getElementById('logo').addEventListener('click', (e)=>{
        e.preventDefault();
        this.show('home');
      });
    },

    navHtml() {
      if(this.session && this.session.loggedIn){
        return `
          <span class="nav-user">Salam, <b>${this.escape(this.session.username)}</b></span>
          <button class="btn btn-yellow" onclick="app.show('profile')">Profil</button>
          <button class="btn btn-yellow" onclick="app.logout()">Çıxış</button>
        `;
      }
      return `
        <button class="btn btn-outline" onclick="app.show('auth')">Daxil ol</button>
        <button class="btn btn-yellow" onclick="app.show('auth', { mode: 'signup' })">Qeydiyyatdan Keç</button>
      `;
    },

    updateNav() {
      document.getElementById('navActions').innerHTML = this.navHtml();
    },

    /* ---------- Page switching (mutual exclusivity) ---------- */
    show(page, data) {
      const to = document.getElementById('page-'+page);
      if(!to) return;

      document.querySelectorAll('.page').forEach(el=>{
        el.classList.remove('page-current','page-enter');
        el.classList.add('page-hidden');
      });

      to.classList.remove('page-hidden');
      to.classList.add('page-enter');
      requestAnimationFrame(()=>{
        to.classList.remove('page-enter');
        to.classList.add('page-current');
      });

      this.currentPage = page;
      this.onPageShow(page, data || {});
      window.scrollTo(0,0);
    },

    onPageShow(page, data) {
      if(page === 'auth') {
        this.authInit(data || {});
      } else if(page === 'games') {
        this.renderGames();
      } else if(page === 'profile') {
        this.renderProfile();
      } else if(page === 'signup') {
        this.showSignup();
      } else if(page === 'snake') {
        this.initSnakeGame();
      }
    },

    /* ---------- Games ---------- */
    renderGames() {
      const games = [
        {id:'clicker',title:'Klikləyici',icon:'🖱️',desc:'Sadə klikləmə oyunu.', status:'comingSoon'},
        {id:'memory',title:'Yaddaş Oyunu',icon:'🧠',desc:'Eyni kartları tapın.', status:'comingSoon'},
        {id:'snake',title:'Snake Oyunu',icon:'🐍',desc:'Strateji oyun.', status:'playable'}
      ];
      const html = games.map(g=>`
        <div class="game-card${g.status === 'comingSoon' ? ' coming-soon' : ''}" onclick="app.launchGame('${g.id}')">
          <span class="icon">${g.icon}</span>
          <h3>${this.escape(g.title)}</h3>
          <p>${this.escape(g.desc)}</p>
          ${g.status === 'comingSoon' ? '<div class="coming-soon-badge">Tezliklə</div>' : '<button class="btn btn-small play-btn">Oynat</button>'}
        </div>
      `).join('');
      const grid = document.getElementById('gamesGrid');
      const gridPage = document.getElementById('gamesGridPage');
      if(grid) grid.innerHTML = html;
      if(gridPage) gridPage.innerHTML = html;
    },

    launchGame(id) {
      if(id === 'snake') {
        this.show('snake');
      } else {
        this.toast('Oynamaq üçün daxil olun.');
        this.show('auth');
      }
    },

    /* ---------- SNAKE GAME ---------- */
    snake: {
      gridSize: 20,
      tileSize: 20,
      direction: {x: 1, y: 0},
      nextDirection: {x: 1, y: 0},
      interval: null,
      isPaused: false,
      score: 0,
      highScore: parseInt(localStorage.getItem('snakeHighScore') || '0', 10),
      segments: [],
      particles: []
    },

    initSnakeGame(){
      const gameArea = document.getElementById('snake-game-area');
      if(!gameArea) return;

      // Cleanup any existing interval, event listeners, and game-over overlay
      this.cleanupControls();
      clearInterval(this.snake.interval);
      const existingOverlay = document.querySelector('.game-over');
      if(existingOverlay) existingOverlay.remove();

      gameArea.innerHTML = '';
      const gridCount = this.snake.gridSize;
      for(let i = 0; i < gridCount * gridCount; i++){
        const tile = document.createElement('div');
        tile.className = 'snake-tile';
        tile.dataset.index = i;
        gameArea.appendChild(tile);
      }

      const startPos = Math.floor((gridCount * gridCount) / 2);
      this.snake.segments = [startPos, startPos - gridCount, startPos - (2 * gridCount)];
      this.snake.direction = {x: 1, y: 0};
      this.snake.nextDirection = {x: 1, y: 0};
      this.snake.isPaused = false;
      this.snake.score = 0;

      document.getElementById('snake-score').textContent = '0';
      document.getElementById('snake-highscore').textContent = this.snake.highScore;

      this.foodPos = this.spawnFood();
      this.drawSnake();
      this.drawFood();

      this.setupControls();

      clearInterval(this.snake.interval);
      this.snake.interval = setInterval(() => this.gameLoop(), 150);
    },

    spawnFood(){
      const gridCount = this.snake.gridSize;
      let newPos;
      let valid = false;
      while(!valid){
        newPos = Math.floor(Math.random() * (gridCount * gridCount));
        valid = !this.snake.segments.includes(newPos);
      }
      return newPos;
    },

    drawSnake(){
      const tiles = document.querySelectorAll('.snake-tile');
      tiles.forEach((tile) => {
        const idx = parseInt(tile.dataset.index);
        tile.classList.remove('snake-body', 'snake-head');
        if(this.snake.segments.includes(idx)){
          tile.classList.add(this.snake.segments[0] === idx ? 'snake-head' : 'snake-body');
        }
      });
    },

    drawFood(){
      const tiles = document.querySelectorAll('.snake-tile');
      tiles.forEach(tile => tile.classList.remove('food'));
      const foodTile = document.querySelector(`[data-index="${this.foodPos}"]`);
      if(foodTile) foodTile.classList.add('food');
    },

    setupControls(){
      const keyHandler = (e) => {
        if(e.key === 'ArrowUp' && this.snake.direction.y !== 1){
          this.snake.nextDirection = {x: 0, y: -1};
        } else if(e.key === 'ArrowDown' && this.snake.direction.y !== -1){
          this.snake.nextDirection = {x: 0, y: 1};
        } else if(e.key === 'ArrowLeft' && this.snake.direction.x !== 1){
          this.snake.nextDirection = {x: -1, y: 0};
        } else if(e.key === 'ArrowRight' && this.snake.direction.x !== -1){
          this.snake.nextDirection = {x: 1, y: 0};
        } else if(e.key === 'p' || e.key === 'P'){
          this.togglePause();
        } else if(e.key === 'r' || e.key === 'R'){
          this.restartGame();
        }
      };
      document.addEventListener('keydown', keyHandler);
      this.snake._keyHandler = keyHandler;

      const gameArea = document.getElementById('snake-game-area');
      let touchStartX = 0;
      let touchStartY = 0;

      gameArea.addEventListener('touchstart', (e) => {
        touchStartX = e.changedTouches[0].clientX;
        touchStartY = e.changedTouches[0].clientY;
      }, {passive: false});

      gameArea.addEventListener('touchend', (e) => {
        const diffX = e.changedTouches[0].clientX - touchStartX;
        const diffY = e.changedTouches[0].clientY - touchStartY;

        if(Math.abs(diffX) > Math.abs(diffY)){
          if(diffX > 30 && this.snake.direction.x !== 1){
            this.snake.nextDirection = {x: -1, y: 0};
          } else if(diffX < -30 && this.snake.direction.x !== -1){
            this.snake.nextDirection = {x: 1, y: 0};
          }
        } else {
          if(diffY > 30 && this.snake.direction.y !== 1){
            this.snake.nextDirection = {x: 0, y: -1};
          } else if(diffY < -30 && this.snake.direction.y !== -1){
            this.snake.nextDirection = {x: 0, y: 1};
          }
        }
      }, {passive: false});
    },

    cleanupControls(){
      if(this.snake._keyHandler){
        document.removeEventListener('keydown', this.snake._keyHandler);
        this.snake._keyHandler = null;
      }
    },

    gameLoop(){
      if(this.snake.isPaused) return;

      this.snake.direction = {...this.snake.nextDirection};

      const head = this.snake.segments[0];
      const gridCount = this.snake.gridSize;
      let newHead;

      switch(this.snake.direction.x){
        case 1: newHead = head + 1; break;
        case -1: newHead = head - 1; break;
        default: newHead = head;
      }
      switch(this.snake.direction.y){
        case 1: newHead = head + gridCount; break;
        case -1: newHead = head - gridCount; break;
        default: break;
      }

      // Wall collision (no wrap-around)
      if(newHead < 0 || newHead >= gridCount * gridCount || this.snake.segments.includes(newHead)){
        this.gameOver();
        return;
      }

      // Edge wrapping prevention
      if((head % gridCount === 0 && this.snake.direction.x === -1) ||
         (head % gridCount === gridCount - 1 && this.snake.direction.x === 1)) {
        this.gameOver();
        return;
      }

      this.snake.segments.unshift(newHead);

      if(newHead === this.foodPos){
        this.snake.score++;
        document.getElementById('snake-score').textContent = this.snake.score;
        if(this.snake.score > this.snake.highScore){
          this.snake.highScore = this.snake.score;
          localStorage.setItem('snakeHighScore', this.snake.score.toString());
          document.getElementById('snake-highscore').textContent = this.snake.highScore;
        }
        this.foodPos = this.spawnFood();
        this.drawFood();
      } else {
        this.snake.segments.pop();
      }

      this.drawSnake();
    },

    togglePause(){
      this.snake.isPaused = !this.snake.isPaused;
      const btn = document.querySelector('.pause-btn');
      if(btn){
        btn.textContent = this.snake.isPaused ? 'Başla' : 'Dur';
      }
      this.toast(this.snake.isPaused ? 'Oynama durduruldu.' : 'Oynağa qaydıldı.');
    },

    restartGame(){
      const existingOverlay = document.querySelector('.game-over');
      if(existingOverlay) existingOverlay.remove();

      const gridCount = this.snake.gridSize;
      const startPos = Math.floor((gridCount * gridCount) / 2);
      this.snake.segments = [startPos, startPos - gridCount, startPos - (2 * gridCount)];
      this.snake.direction = {x: 1, y: 0};
      this.snake.nextDirection = {x: 1, y: 0};
      this.snake.isPaused = false;
      this.snake.score = 0;
      document.getElementById('snake-score').textContent = '0';
      this.foodPos = this.spawnFood();
      this.drawFood();
      this.drawSnake();
      clearInterval(this.snake.interval);
      this.snake.interval = setInterval(() => this.gameLoop(), 150);
    },

    gameOver(){
      clearInterval(this.snake.interval);
      const overlay = document.createElement('div');
      overlay.className = 'game-over';
      overlay.innerHTML = `
        <div style="position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.8);z-index:1000;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;">
          <h2 style="color:#FFD200;">Oyun Bitdi</h2>
          <p style="margin:10px 0;color:#fff;">Skor: ${this.snake.score}</p>
          <button class="btn btn-yellow" onclick="app.restartGame()">Yenilə</button>
          <button class="btn btn-outline" onclick="app.show('profile')">Profil</button>
        </div>
      `;
      document.body.appendChild(overlay);
    },

    /* ---------- PROFILE ---------- */
    renderProfile() {
      if(!this.session || !this.session.loggedIn) return;
      document.getElementById('profileInfo').innerHTML = `
        <div><b>İstifadəçi:</b> ${this.escape(this.session.username)}</div>
        <div><b>E-poçt:</b> ${this.escape(this.session.email || '—')}</div>
        <div><b>Skor:</b> ${this.snake.score || 0}</div>
      `;
    },

    /* ---------- AUTH ---------- */
    authInit(data) {
      const mode = data.mode || 'login';
      this.showAuth(mode);
    },

    showAuth(mode) {
      const card = document.getElementById('authCard');
      if(mode === 'login') {
        card.innerHTML = `
          <h2>Daxil ol</h2>
          <p class="hint">Email və şifrə ilə giriş.</p>
          <div class="form-group">
            <label>E-poçt ünvanı</label>
            <input type="email" id="liEmail" placeholder="ad@mail.com">
          </div>
          <div class="form-group">
            <label>Şifrə</label>
            <input type="password" id="liPassword" placeholder="Şifrə">
          </div>
          <div style="text-align:right;margin:8px 0 6px;">
            <a href="#" onclick="app.show('auth', { mode: 'signup' })" style="color:var(--yellow);font-size:0.9rem;">Hesabınız yoxdursa? Qeydiyyatdan Keç</a>
          </div>
          <button class="btn btn-yellow" onclick="app.login()">Daxil ol</button>
        `;
      } else {
        this.showSignup();
      }
    },

    showSignup() {
      const card = document.getElementById('authCard');
      card.innerHTML = `
        <h2>Qeydiyyatdan Keç</h2>
        <p class="hint">İstifadəçi adı, email və şifrə ilə qeydiyyat.</p>
        <div class="form-group">
          <label>İstifadəçi adı</label>
          <input type="text" id="suUsername" placeholder="vazed_123" maxlength="30">
          <div class="err-msg" id="errUsername"></div>
        </div>
        <div class="form-group">
          <label>E-poçt ünvanı</label>
          <input type="email" id="suEmail" placeholder="ad@mail.com">
          <div class="err-msg" id="errEmail"></div>
        </div>
        <div class="form-group">
          <label>Şifrə</label>
          <input type="password" id="suPassword" placeholder="Şifrə">
          <div class="err-msg" id="errPassword"></div>
        </div>
        <div class="form-group">
          <label>Şifrəni təkrarla</label>
          <input type="password" id="suConfirm" placeholder="Şifrəni yenidən daxil edin">
          <div class="err-msg" id="errConfirm"></div>
        </div>
        <div class="step-actions">
          <button class="btn btn-outline" onclick="app.register()">Qeydiyyatdan Keç</button>
        </div>
      `;
    },

    register() {
      const username = document.getElementById('suUsername').value.trim();
      const email = document.getElementById('suEmail').value.trim();
      const password = document.getElementById('suPassword').value;
      const confirmPassword = document.getElementById('suConfirm').value;

      if(!username || !email || !password || !confirmPassword){
        this.toast('Bütün xanaları doldurun.');
        return;
      }

      if(password !== confirmPassword){
        this.toast('Şifrələr uyğun gəlmir.');
        return;
      }

      if(!/^[a-zA-Z0-9_]{3,30}$/.test(username)){
        this.toast('İstifadəçi adı 3-30 simvol, hərf/rəqəm/_ olmalıdır.');
        return;
      }

      const passRegex = /^(?=.*[A-Za-z])(?=.*\d)(?=.[!@#$%^&*.,?]).{6,16}$/;
      if(!passRegex.test(password)){
        this.toast('Şifrə 6-16 simvol, hərf+rəqəm+xüsusi simvol ehtiva etməlidir.');
        return;
      }

      fetch('/api/auth/register', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({username, email, password})
      })
      .then(res => res.json())
      .then(result => {
        if(result.success){
          this.toast('Qeydiyyat Supabase/API ilə tamamlandı. E-poçt doğrulaması tələb edilmir.');
          this.loginAfterRegister(username, email, password);
        } else {
          this.toast('Qeydiyyat xətası: ' + (result.error || ''));
        }
      })
      .catch(err => {
        this.toast('Server xətası: ' + err.message);
      });
    },

    loginAfterRegister(username, email, password) {
      fetch('/api/auth/session', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({ action: 'login', email, password })
      })
      .then(res => res.json())
      .then(result => {
        if(result.success && result.user){
          this.session = {
            username: result.user.username || result.user.email || username,
            email: result.user.email || email,
            loggedIn: true
          };
          this.updateNav();
          this.toast('Avtomatik daxil olundu.');
          this.show('profile');
        } else {
          this.toast('Qeydiyyat tamamlandı, lakin daxil olma imkan yoxdu.');
        }
      })
      .catch(err => {
        console.error('Login after register error:', err);
      });
    },

    /* ---------- LOGIN ---------- */
    login() {
      const email = document.getElementById('liEmail').value.trim();
      const password = document.getElementById('liPassword').value;

      if(!email || !password){
        this.toast('İstifadəçi adı və ya şifrə daxil edin.');
        return;
      }

      fetch('/api/auth/session', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({ action: 'login', email, password })
      })
      .then(res => res.json())
      .then(result => {
        if(result.success && result.user){
          this.session = {
            username: result.user.username || result.user.email || 'user',
            email: result.user.email || '',
            loggedIn: true
          };
          this.updateNav();
          this.toast('Daxil olundu.');
          this.show('profile');
        } else {
          this.toast('Yanlış e-poçt və ya şifrə. Daxil olma imkan yoxdur.');
        }
      })
      .catch(err => {
        console.error('Login error:', err);
        this.toast('Xəta baş verdi: ' + err.message);
      });
    },

    /* ---------- LOGOUT ---------- */
    logout() {
      fetch('/api/auth/session', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({ action: 'logout' })
      })
      .then(()=>{})
      .catch(()=>{});

      document.cookie = 'supabase_access_token=; Path=/; HttpOnly; Expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Strict';
      document.cookie = 'supabase_refresh_token=; Path=/; HttpOnly; Expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Strict';

      this.session = null;
      this.updateNav();
      this.toast('Sistemdən çıxış etdiniz.');
      this.show('home');
    },

    /* ---------- UTILS ---------- */
    escape(s){
      return String(s).replace(/[&<>\"']/g, c=>{
        const map = { '&': '&', '<': '<', '>': '>', '"': '"', "'": "'" };
        return map[c];
      });
    },

    toast(msg){
      const t = document.getElementById('toast');
      t.textContent = msg;
      t.classList.add('show');
      setTimeout(()=>t.classList.remove('show'), 3000);
    },

    bindGlobal() {
      document.addEventListener('keydown', (e)=>{
        if(e.key === 'Enter'){
          const active = document.activeElement;
          if(active && active.id === 'liPassword') this.login();
        }
      });
    }
  };

  window.app = app;
  document.addEventListener('DOMContentLoaded', ()=>app.init());
})();