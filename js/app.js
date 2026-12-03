/* ========== VAZEDGAME — Professional Gaming Platform ========== */
(function(){
  const app = {
    currentPage: 'home',
    session: null,

    /* ---------- Init ---------- */
    init(){
      // Session state is unknown until the server answers; the nav stays
      // empty meanwhile so it does not flash "Daxil ol" for signed-in users.
      this.session = { loggedIn: false, loading: true };
      this.bindNav();
      this.bindGlobal();
      this.renderGames();
      this.show('home');
      this.restoreSession();
    },

    /* ---------- Authentication State ---------- */
    // Session tokens live in HttpOnly cookies that JavaScript cannot (and
    // should not) read. The server reports who is signed in instead.
    async restoreSession(){
      let next = { loggedIn: false };
      try {
        const res = await fetch('/api/auth/session', {
          method: 'GET',
          credentials: 'same-origin',
          headers: { 'Accept': 'application/json' }
        });
        let data = null;
        try { data = await res.json(); } catch(e) { data = null; }
        if(res.ok && data && data.authenticated && data.user){
          next = this.sessionFromUser(data.user);
        } else if(res.status === 503){
          this.toast('Sessiya yoxlanıla bilmədi. Zəhmət olmasa, səhifəni yeniləyin.');
        }
      } catch(e) {
        // Network failure: treat as signed out for this page view only.
      }
      this.session = next;
      this.updateNav();
      if(this.currentPage === 'profile'){
        if(next.loggedIn) this.renderProfile();
        else this.show('profile'); // redirects to login
      }
    },

    sessionFromUser(user){
      return {
        loggedIn: true,
        id: String(user.id || ''),
        email: String(user.email || ''),
        username: String(user.username || ''),
        displayName: String(user.displayName || '')
      };
    },

    displayNameOf(session){
      return session.username || session.email || 'İstifadəçi';
    },

    /* ---------- Navigation ---------- */
    bindNav() {
      this.updateNav();
      document.getElementById('logo').addEventListener('click', (e)=>{
        e.preventDefault();
        this.show('home');
      });
    },

    makeButton(label, className, onClick){
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = className;
      btn.textContent = label;
      btn.addEventListener('click', onClick);
      return btn;
    },

    // Built with DOM APIs + textContent so user data can never become HTML.
    updateNav() {
      const nav = document.getElementById('navActions');
      nav.replaceChildren();
      const s = this.session;
      if(s && s.loading) return;

      if(s && s.loggedIn){
        const greet = document.createElement('span');
        greet.className = 'nav-user';
        const name = document.createElement('b');
        name.textContent = this.displayNameOf(s);
        greet.append('Salam, ', name);
        nav.append(
          greet,
          this.makeButton('Profil', 'btn btn-yellow', ()=>this.show('profile')),
          this.makeButton('Çıxış', 'btn btn-yellow', ()=>this.logout())
        );
        return;
      }
      nav.append(
        this.makeButton('Daxil ol', 'btn btn-outline', ()=>this.show('auth')),
        this.makeButton('Qeydiyyatdan Keç', 'btn btn-yellow', ()=>this.show('auth', { mode: 'signup' }))
      );
    },

    /* ---------- Page switching (mutual exclusivity) ---------- */
    show(page, data) {
      // Signed-out users asking for the profile are sent to login. Decided
      // here, before switching, so show() is never called from inside show().
      if(page === 'profile' && !(this.session && (this.session.loggedIn || this.session.loading))){
        this.toast('Profilə baxmaq üçün daxil olun.');
        page = 'auth';
        data = { mode: 'login' };
      }
      const to = document.getElementById('page-'+page);
      if(!to) return;

      // Cleanup snake game when leaving the snake page
      if(this.currentPage === 'snake' && page !== 'snake'){
        this.cleanupSnakeGame();
      }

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

    cleanupSnakeGame(){
      clearInterval(this.snake.interval);
      this.snake.interval = null;
      this.snake.isStarted = false;
      this.snake.isPaused = false;
      const overlay = document.querySelector('.game-over');
      if(overlay) overlay.remove();
    },

    onPageShow(page, data) {
      if(page === 'auth') {
        this.authInit(data || {});
      } else if(page === 'games') {
        this.renderGames();
      } else if(page === 'profile') {
        this.renderProfile();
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
      isStarted: false,
      score: 0,
      highScore: parseInt(localStorage.getItem('snakeHighScore') || '0', 10),
      segments: [],
      obstacles: [],
      particles: [],
      color: 'yellow'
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
      this.snake.isStarted = false;
      this.snake.score = 0;
      this.snake.obstacles = this.generateObstacles();

      document.getElementById('snake-score').textContent = '0';
      document.getElementById('snake-highscore').textContent = this.snake.highScore;

      this.foodPos = this.spawnFood();
      this.drawSnake();
      this.drawFood();
      this.drawObstacles();

      // Set start button to "Başla" (not started state)
      const startBtn = document.querySelector('.pause-btn');
      if(startBtn){
        startBtn.textContent = 'Başla';
        startBtn.onclick = () => this.toggleStartPause();
      }

      this.setupControls();

      // Do NOT auto-start the interval — wait for user to click "Başla"
      clearInterval(this.snake.interval);
    },

    spawnFood(){
      const gridCount = this.snake.gridSize;
      let newPos;
      let valid = false;
      while(!valid){
        newPos = Math.floor(Math.random() * (gridCount * gridCount));
        valid = !this.snake.segments.includes(newPos)
             && !this.snake.obstacles.includes(newPos)
             && newPos !== this.foodPos;
      }
      return newPos;
    },

    generateObstacles(){
      const gridCount = this.snake.gridSize;
      const total = gridCount * gridCount;
      const obstacleCount = Math.floor(total * 0.06); // ~6% of tiles = ~24 obstacles
      const obstacles = [];
      const occupied = new Set([...this.snake.segments, this.foodPos || -1]);
      while(obstacles.length < obstacleCount){
        const pos = Math.floor(Math.random() * total);
        if(!occupied.has(pos) && !obstacles.includes(pos)){
          obstacles.push(pos);
          occupied.add(pos);
        }
      }
      return obstacles;
    },

    drawObstacles(){
      const tiles = document.querySelectorAll('.snake-tile');
      tiles.forEach(tile => tile.classList.remove('obstacle'));
      this.snake.obstacles.forEach(idx=>{
        const tile = document.querySelector(`[data-index="${idx}"]`);
        if(tile) tile.classList.add('obstacle');
      });
    },

    setSnakeColor(color, btn){
      this.snake.color = color;
      this.drawSnake();
      // Update active state on color buttons
      document.querySelectorAll('.color-btn').forEach(b=>{
        b.classList.remove('active');
      });
      if(btn) btn.classList.add('active');
    },

    drawSnake(){
      const tiles = document.querySelectorAll('.snake-tile');
      tiles.forEach((tile) => {
        const idx = parseInt(tile.dataset.index);
        tile.classList.remove('snake-body', 'snake-head', 'obstacle',
          'snake-color-blue', 'snake-color-red', 'snake-color-green', 'snake-color-yellow');
        if(this.snake.segments.includes(idx)){
          const isHead = this.snake.segments[0] === idx;
          tile.classList.add(isHead ? 'snake-head' : 'snake-body');
          tile.classList.add('snake-color-' + this.snake.color);
        }
      });
      this.drawObstacles();
    },

    drawFood(){
      const tiles = document.querySelectorAll('.snake-tile');
      tiles.forEach(tile => tile.classList.remove('food'));
      const foodTile = document.querySelector(`[data-index="${this.foodPos}"]`);
      if(foodTile) foodTile.classList.add('food');
    },

    setupControls(){
      const keyHandler = (e) => {
        if(e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === 'ArrowRight'){
          e.preventDefault();
        }
        if(e.key === 'ArrowUp' && this.snake.direction.y !== 1){
          this.snake.nextDirection = {x: 0, y: -1};
        } else if(e.key === 'ArrowDown' && this.snake.direction.y !== -1){
          this.snake.nextDirection = {x: 0, y: 1};
        } else if(e.key === 'ArrowLeft' && this.snake.direction.x !== 1){
          this.snake.nextDirection = {x: -1, y: 0};
        } else if(e.key === 'ArrowRight' && this.snake.direction.x !== -1){
          this.snake.nextDirection = {x: 1, y: 0};
        } else if(e.key === 'p' || e.key === 'P'){
          this.toggleStartPause();
        } else if(e.key === 'r' || e.key === 'R'){
          this.restartGame();
        }
      };
      document.addEventListener('keydown', keyHandler);
      this.snake._keyHandler = keyHandler;

      const gameArea = document.getElementById('snake-game-area');
      let touchStartX = 0;
      let touchStartY = 0;

      const touchStart = (e) => {
        touchStartX = e.changedTouches[0].clientX;
        touchStartY = e.changedTouches[0].clientY;
      };
      const touchEnd = (e) => {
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
      };

      gameArea.addEventListener('touchstart', touchStart, {passive: false});
      gameArea.addEventListener('touchend', touchEnd, {passive: false});
      this.snake._touchStart = touchStart;
      this.snake._touchEnd = touchEnd;
    },

    cleanupControls(){
      if(this.snake._keyHandler){
        document.removeEventListener('keydown', this.snake._keyHandler);
        this.snake._keyHandler = null;
      }
      const gameArea = document.getElementById('snake-game-area');
      if(gameArea){
        if(this.snake._touchStart){
          gameArea.removeEventListener('touchstart', this.snake._touchStart);
          this.snake._touchStart = null;
        }
        if(this.snake._touchEnd){
          gameArea.removeEventListener('touchend', this.snake._touchEnd);
          this.snake._touchEnd = null;
        }
      }
    },

    gameLoop(){
      if(!this.snake.isStarted || this.snake.isPaused) return;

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

      // Obstacle collision
      if(this.snake.obstacles.includes(newHead)){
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

    toggleStartPause(){
      if(!this.snake.isStarted){
        // Start the game
        this.snake.isStarted = true;
        this.snake.isPaused = false;
        clearInterval(this.snake.interval);
        this.snake.interval = setInterval(() => this.gameLoop(), 150);
        const btn = document.querySelector('.pause-btn');
        if(btn) btn.textContent = 'Dur';
        this.toast('Oyun başlandı.');
        return;
      }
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
      this.snake.isStarted = false;
      this.snake.score = 0;
      this.snake.obstacles = this.generateObstacles();
      document.getElementById('snake-score').textContent = '0';
      this.foodPos = this.spawnFood();
      this.drawFood();
      this.drawSnake();
      clearInterval(this.snake.interval);

      const startBtn = document.querySelector('.pause-btn');
      if(startBtn){
        startBtn.textContent = 'Başla';
        startBtn.onclick = () => this.toggleStartPause();
      }
    },

    gameOver(){
      clearInterval(this.snake.interval);
      this.snake.isStarted = false;
      this.snake.isPaused = false;
      const startBtn = document.querySelector('.pause-btn');
      if(startBtn){
        startBtn.textContent = 'Başla';
        startBtn.onclick = () => this.toggleStartPause();
      }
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
      const info = document.getElementById('profileInfo');
      info.replaceChildren();
      const s = this.session;

      if(s && s.loading){
        info.textContent = 'Yüklənir...';
        return; // restoreSession() re-renders when the answer arrives
      }
      if(!s || !s.loggedIn) return; // show() already redirects to login

      const rows = [['İstifadəçi', s.username || '—']];
      if(s.displayName) rows.push(['Ad', s.displayName]);
      rows.push(['E-poçt', s.email || '—'], ['Skor', String(this.snake.score || 0)]);

      rows.forEach(([label, value])=>{
        const row = document.createElement('div');
        const b = document.createElement('b');
        b.textContent = label + ':';
        row.append(b, ' ' + value);
        info.appendChild(row);
      });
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
          <div style="display:flex;align-items:center;gap:6px;margin-top:4px;font-size:0.85rem;">
            <input type="checkbox" id="liShowPassword" onclick="app.togglePasswordVisibility('liPassword')" style="width:16px;height:16px;margin:0;">
            <label for="liShowPassword" style="color:var(--gray);margin:0;cursor:pointer;">Şifrəni göstər</label>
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
          <label>Şifrə yarat</label>
          <input type="password" id="suPassword" placeholder="Şifrə">
          <div class="err-msg" id="errPassword"></div>
        </div>
        <div style="display:flex;align-items:center;gap:6px;margin-top:4px;font-size:0.85rem;">
          <input type="checkbox" id="suShowPassword" onclick="app.togglePasswordVisibility('suPassword')" style="width:16px;height:16px;margin:0;">
          <label for="suShowPassword" style="color:var(--gray);margin:0;cursor:pointer;">Şifrəni göstər</label>
        </div>
        <div class="form-group">
          <label>Şifrəni təkrarla</label>
          <input type="password" id="suConfirm" placeholder="Şifrəni yenidən daxil edin">
          <div class="err-msg" id="errConfirm"></div>
        </div>
        <div style="display:flex;align-items:center;gap:6px;margin-top:4px;font-size:0.85rem;">
          <input type="checkbox" id="suShowConfirm" onclick="app.togglePasswordVisibility('suConfirm')" style="width:16px;height:16px;margin:0;">
          <label for="suShowConfirm" style="color:var(--gray);margin:0;cursor:pointer;">Şifrəni göstər</label>
        </div>
        <div class="step-actions">
          <button class="btn btn-outline" onclick="app.register()">Qeydiyyatdan Keç</button>
        </div>
        <div style="text-align:center;margin-top:12px;font-size:0.9rem;color:var(--gray);">
          Artıq hesabınız var? <a href="#" onclick="app.show('auth', { mode: 'login' })" style="color:var(--yellow);">Daxil olun</a>
        </div>
      `;
    },

    register() {
      // Prevent duplicate submissions
      if(this.registering) return;
      this.registering = true;

      const btn = document.querySelector('#authCard .btn-outline');
      if(btn) btn.textContent = 'Göndərilir...';

      const username = document.getElementById('suUsername').value.trim();
      const email = document.getElementById('suEmail').value.trim();
      const password = document.getElementById('suPassword').value;
      const confirmPassword = document.getElementById('suConfirm').value;

      // Clear previous field errors
      ['suUsername','suEmail','suPassword','suConfirm'].forEach(id=>{
        const el = document.getElementById(id);
        const err = document.getElementById(id.replace('su','err'));
        if(el) el.classList.remove('error');
        if(err) err.classList.remove('show');
      });

      if(!username || !email || !password || !confirmPassword){
        this.toast('Bütün xanaları doldurun.');
        this.registering = false;
        if(btn) btn.textContent = 'Qeydiyyatdan Keç';
        return;
      }

      if(password !== confirmPassword){
        this.showFieldError('suConfirm', 'Şifrələr eyni deyil.');
        this.registering = false;
        if(btn) btn.textContent = 'Qeydiyyatdan Keç';
        return;
      }

      if(!/^[a-zA-Z0-9_]{3,30}$/.test(username)){
        this.showFieldError('suUsername', 'İstifadəçi adı 3-30 simvol, hərf/rəqəm/_ olmalıdır.');
        this.registering = false;
        if(btn) btn.textContent = 'Qeydiyyatdan Keç';
        return;
      }

      if(password.length < 6){
        this.showFieldError('suPassword', 'Şifrə minimum 6 simvoldan ibarət olmalıdır.');
        this.registering = false;
        if(btn) btn.textContent = 'Qeydiyyatdan Keç';
        return;
      }

      this.postJson('/api/auth/register', {username, email, password})
      .then(({status, data}) => {
        this.registering = false;
        if(btn) btn.textContent = 'Qeydiyyatdan Keç';
        if(data && data.success){
          if(data.authenticated && data.user){
            this.session = this.sessionFromUser(data.user);
            this.updateNav();
            this.toast('Qeydiyyat uğurla tamamlandı.');
            this.show('profile');
          } else if(data.requireEmailVerification){
            this.toast(data.message || 'Qeydiyyat tamamlandı. E-poçtunuzu təsdiqləyin.');
            this.show('auth', { mode: 'login' });
          } else {
            this.toast('Qeydiyyat uğurla tamamlandı.');
            this.loginAfterRegister(email, password);
          }
          return;
        }
        const msg = (data && data.error) || 'Qeydiyyat tamamlanmadı.';
        if(status === 409 && data && data.code === 'USERNAME_TAKEN'){
          this.showFieldError('suUsername', msg);
        } else {
          this.toast('Qeydiyyat xətası: ' + msg);
        }
      })
      .catch(() => {
        this.registering = false;
        if(btn) btn.textContent = 'Qeydiyyatdan Keç';
        this.toast('Serverlə əlaqə yaradılmadı. İnternet bağlantınızı yoxlayın.');
      });
    },

    showFieldError(fieldId, msg){
      // suUsername -> errUsername, suEmail -> errEmail, ...
      const err = document.getElementById(fieldId.replace(/^su/, 'err'));
      const inp = document.getElementById(fieldId);
      if(err){ err.textContent = msg; err.classList.add('show'); }
      if(inp) inp.classList.add('error');
      // Clear error on input
      if(inp){
        const clear = ()=>{
          inp.classList.remove('error');
          if(err) err.classList.remove('show');
          inp.removeEventListener('input', clear);
        };
        inp.addEventListener('input', clear);
      }
    },

    loginAfterRegister(email, password) {
      this.postJson('/api/auth/login', {email, password})
      .then(({data}) => {
        if(data && data.success && data.user){
          this.session = this.sessionFromUser(data.user);
          this.updateNav();
          this.toast('Avtomatik daxil olundu.');
          this.show('profile');
        } else {
          this.toast('Qeydiyyat tamamlandı, lakin avtomatik daxil olmaq mümkün olmadı. Zəhmət olmasa, daxil olun.');
        }
      })
      .catch(() => {
        this.toast('Qeydiyyat tamamlandı. Zəhmət olmasa, daxil olun.');
      });
    },

    /* ---------- LOGIN ---------- */
    login() {
      if(this.loggingIn) return;
      const email = document.getElementById('liEmail').value.trim();
      const password = document.getElementById('liPassword').value;

      if(!email || !password){
        this.toast('E-poçt və şifrəni daxil edin.');
        return;
      }

      this.loggingIn = true;
      this.postJson('/api/auth/login', {email, password})
      .then(({data}) => {
        if(data && data.success && data.user){
          this.session = this.sessionFromUser(data.user);
          this.updateNav();
          this.toast('Daxil olundu.');
          this.show('profile');
        } else {
          this.toast((data && data.error) || 'Daxil olmaq mümkün olmadı.');
        }
      })
      .catch(() => {
        this.toast('Serverlə əlaqə yaradılmadı. İnternet bağlantınızı yoxlayın.');
      })
      .finally(() => { this.loggingIn = false; });
    },

    /* ---------- LOGOUT ---------- */
    // HttpOnly cookies can only be cleared by the server.
    async logout() {
      if(this.loggingOut) return;
      this.loggingOut = true;
      let ok = false;
      try {
        const result = await this.postJson('/api/auth/logout', {});
        ok = result.ok;
      } catch(e) {
        ok = false;
      }
      this.loggingOut = false;

      if(!ok){
        this.toast('Çıxış zamanı xəta baş verdi. Zəhmət olmasa, yenidən cəhd edin.');
        return;
      }
      this.session = { loggedIn: false };
      this.updateNav();
      this.toast('Sistemdən çıxış etdiniz.');
      this.show('home');
    },

    /* ---------- UTILS ---------- */
    async postJson(url, body){
      const res = await fetch(url, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify(body || {})
      });
      let data = null;
      try { data = await res.json(); } catch(e) { data = null; }
      return { ok: res.ok, status: res.status, data };
    },

    // HTML-escapes text for the few remaining template strings. Prefer
    // textContent for anything that comes from a user.
    escape(s){
      const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
      return String(s).replace(/[&<>"']/g, c => map[c]);
    },

    togglePasswordVisibility(inputId){
      const input = document.getElementById(inputId);
      if(!input) return;
      if(input.type === 'password'){
        input.type = 'text';
      } else {
        input.type = 'password';
      }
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