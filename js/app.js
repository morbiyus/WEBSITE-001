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

      fetch('/api/auth/register', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({username, email, password})
      })
      .then(res => res.json())
      .then(result => {
        this.registering = false;
        if(btn) btn.textContent = 'Qeydiyyatdan Keç';
        if(result.success){
          this.toast('Qeydiyyat Supabase/API ilə tamamlandı. E-poçt doğrulaması tələb edilmir.');
          this.loginAfterRegister(email, password);
        } else {
          this.toast('Qeydiyyat xətası: ' + (result.error || ''));
        }
      })
      .catch(err => {
        this.registering = false;
        if(btn) btn.textContent = 'Qeydiyyatdan Keç';
        this.toast('Server xətası: ' + err.message);
      });
    },

    showFieldError(fieldId, msg){
      const err = document.getElementById('err' + fieldId.charAt(0).toUpperCase() + fieldId.slice(1));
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
      fetch('/api/auth/login', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({email, password})
      })
      .then(res => res.json())
      .then(result => {
        if(result.success && result.user){
          this.session = {
            username: result.user.email || email,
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

      fetch('/api/auth/login', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({email, password})
      })
      .then(res => res.json())
      .then(result => {
        if(result.success && result.user){
          this.session = {
            username: result.user.email || email,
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