// 游戏画布
const canvas = document.getElementById('gameCanvas');

// 游戏变量
let score = 0;
let gameOver = false;
let gameSpeed = 0.015; // 初始游戏速度，固定不再随分数增加
let obstacles = [];
let ammoPickups = []; // 存储弹药补给方块
let enemies = []; // 存储敌人
let lastCloudGenerationTime = 0; // 上次生成云的时间
const cloudGenerationInterval = 5000; // 云生成间隔（毫秒）- 约5秒
let jumpPressed = false;
let animationId = null;
let obstaclesPerGeneration = 1; // 每次生成的障碍物数量，随分数增加
let gameStarted = false; // 游戏是否已经开始

// 子弹系统变量
let bullets = []; // 存储当前场景中的子弹
let enemyBullets = []; // 存储敌人发射的子弹
let currentAmmo = 5; // 当前弹夹中的子弹数
let totalAmmo = 100; // 总子弹数（背包上限改为100）
let maxAmmoPerClip = 5; // 每个弹夹的最大子弹数
let isReloading = false; // 是否正在换弹

// 玩家控制变量
let keys = {};
let playerSpeed = 0.02;

// 相机旋转控制变量
let cameraYaw = 0; // 水平旋转角度
let cameraPitch = 0; // 垂直旋转角度
let isMouseDown = false;
let previousMouseX = 0;
let previousMouseY = 0;
let mouseSensitivity = 0.08; // 调整鼠标灵敏度，使转动更加流畅自然

// 游戏难度设置
let difficulty = 'normal'; // 默认难度

// 键位映射
let keyBindings = {
    forward: 'KeyW',
    backward: 'KeyS',
    left: 'KeyA',
    right: 'KeyD',
    jump: 'Space',
    reload: 'KeyR',
    shoot: 'MouseLeft' // 默认为鼠标左键
};

// 视角移动方式
let cameraControlMode = 'mouse'; // 'mouse' 或 'keyboard'
let cameraRotationSpeed = 0.02; // 键盘控制视角的旋转速度

// ThreeJS变量
let scene, camera, renderer;
let player, ground;
let playerVelocity = new THREE.Vector3();
let playerDirection = new THREE.Vector3();
// 存储云朵对象，用于距离虚化效果
let clouds = [];

// 物理常量
const gravity = 0.002;
// 调整跳跃高度，使其不超过没有跳跃时准心所在的高度，但仍能跳过子弹轨迹下的障碍物
const jumpPower = 0.06; // 适中的跳跃力度

// 初始化Three.js
function initThreeJS() {
    // 创建场景
    scene = new THREE.Scene();
    lastAmmoPickupTime = Date.now(); // 初始化弹药补给时间
    lastCloudGenerationTime = Date.now(); // 初始化云生成时间
    scene.background = new THREE.Color(0x87CEEB);
    
    // 重置相机旋转角度，确保初始朝北
    cameraYaw = 0;
    cameraPitch = 0;

    // 创建相机
    camera = new THREE.PerspectiveCamera(75, canvas.width / canvas.height, 0.1, 1000);
    // 初始位置设为第一人称视角（与玩家位置一致）
    camera.position.set(0, 1.2, 0); // 降低相机高度
    // 初始朝向为北边（x轴正方向，即障碍物生成的方向）
    camera.lookAt(10, 1.2, 0);
    
    // 创建渲染器
    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true });
    // 设置渲染器尺寸为窗口大小
    function onWindowResize() {
        const width = window.innerWidth;
        const height = window.innerHeight;
        
        // 更新相机的宽高比
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
        
        // 更新渲染器尺寸
        renderer.setSize(width, height);
    }
    
    // 初始化调用一次
    onWindowResize();
    
    // 监听窗口大小变化
    window.addEventListener('resize', onWindowResize);
    
    renderer.shadowMap.enabled = true;
    
    // 添加光源
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
    scene.add(ambientLight);
    
    const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
    directionalLight.position.set(5, 10, 7.5);
    directionalLight.castShadow = true;
    scene.add(directionalLight);
    
    // 创建地面
    const groundGeometry = new THREE.PlaneGeometry(20, 10);
    const groundMaterial = new THREE.MeshStandardMaterial({ color: 0x8B4513 });
    ground = new THREE.Mesh(groundGeometry, groundMaterial);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = 0;
    ground.receiveShadow = true;
    scene.add(ground);
    
    // 创建玩家
    const playerGeometry = new THREE.BoxGeometry(0.5, 1, 0.5);
    const playerMaterial = new THREE.MeshStandardMaterial({ color: 0xFF6B6B });
    player = new THREE.Mesh(playerGeometry, playerMaterial);
    player.position.set(0, 0.5, 0);
    player.castShadow = true;
    player.visible = false; // 隐藏玩家方块
    scene.add(player);
    
    // 创建一些云朵
    createClouds();
}

// 开始游戏
function startGame() {
    document.getElementById('mainMenu').style.display = 'none';
    document.getElementById('settingsMenu').style.display = 'none';
    gameStarted = true;
    restartGame();
}

// 显示设置界面
function showSettings() {
    document.getElementById('mainMenu').style.display = 'none';
    document.getElementById('settingsMenu').style.display = 'block';
    // 初始化设置值
    document.getElementById('sensitivitySlider').value = mouseSensitivity;
    document.getElementById('sensitivityValue').textContent = mouseSensitivity.toFixed(2);
    document.getElementById('difficultySelect').value = difficulty;
    
    // 监听灵敏度滑块变化
    document.getElementById('sensitivitySlider').addEventListener('input', function() {
        mouseSensitivity = parseFloat(this.value);
        document.getElementById('sensitivityValue').textContent = mouseSensitivity.toFixed(2);
    });
}

// 保存设置
function saveSettings() {
    difficulty = document.getElementById('difficultySelect').value;
    // 根据难度设置游戏速度
    switch(difficulty) {
        case 'easy':
            gameSpeed = 0.01;
            break;
        case 'normal':
            gameSpeed = 0.015;
            break;
        case 'hard':
            gameSpeed = 0.02;
            break;
    }
    // 保存视角移动方式
    cameraControlMode = document.getElementById('cameraControlSelect').value;
    showMainMenu();
}

// 显示主界面
function showMainMenu() {
    document.getElementById('settingsMenu').style.display = 'none';
    document.getElementById('gameOver').style.display = 'none';
    document.getElementById('mainMenu').style.display = 'block';
    gameStarted = false;
    if (animationId) {
        cancelAnimationFrame(animationId);
        animationId = null;
    }
}

// 退出游戏
function exitGame() {
    if (confirm('确定要退出游戏吗？')) {
        window.close();
    }
}

// 按键绑定函数
function bindKey(keyId) {
    const inputElement = document.getElementById(keyId);
    inputElement.value = '按键...';
    
    function onKeyDown(e) {
        // 防止默认行为
        e.preventDefault();
        
        // 获取按键代码
        const keyCode = e.code;
        
        // 更新输入框显示
        inputElement.value = e.key.toUpperCase();
        
        // 更新键位映射
        switch(keyId) {
            case 'keyForward':
                keyBindings.forward = keyCode;
                break;
            case 'keyBackward':
                keyBindings.backward = keyCode;
                break;
            case 'keyLeft':
                keyBindings.left = keyCode;
                break;
            case 'keyRight':
                keyBindings.right = keyCode;
                break;
            case 'keyJump':
                keyBindings.jump = keyCode;
                break;
            case 'keyReload':
                keyBindings.reload = keyCode;
                break;
            case 'keyShoot':
                keyBindings.shoot = keyCode;
                break;
        }
        
        // 移除事件监听器
        document.removeEventListener('keydown', onKeyDown);
        document.removeEventListener('mousedown', onMouseDown);
    }
    
    function onMouseDown(e) {
        // 防止默认行为
        e.preventDefault();
        
        // 获取鼠标按键
        let mouseButton;
        let displayText;
        switch(e.button) {
            case 0:
                mouseButton = 'MouseLeft';
                displayText = '鼠标左键';
                break;
            case 1:
                mouseButton = 'MouseMiddle';
                displayText = '鼠标中键';
                break;
            case 2:
                mouseButton = 'MouseRight';
                displayText = '鼠标右键';
                break;
            default:
                return; // 忽略其他鼠标按键
        }
        
        // 更新输入框显示
        inputElement.value = displayText;
        
        // 更新键位映射
        switch(keyId) {
            case 'keyForward':
                keyBindings.forward = mouseButton;
                break;
            case 'keyBackward':
                keyBindings.backward = mouseButton;
                break;
            case 'keyLeft':
                keyBindings.left = mouseButton;
                break;
            case 'keyRight':
                keyBindings.right = mouseButton;
                break;
            case 'keyJump':
                keyBindings.jump = mouseButton;
                break;
            case 'keyReload':
                keyBindings.reload = mouseButton;
                break;
            case 'keyShoot':
                keyBindings.shoot = mouseButton;
                break;
        }
        
        // 移除事件监听器
        document.removeEventListener('keydown', onKeyDown);
        document.removeEventListener('mousedown', onMouseDown);
    }
    
    // 添加事件监听器
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onMouseDown);
}

// 创建云朵
function createClouds() {
    // 使用transparent材质，允许调整透明度，添加柔和的发光效果
    const cloudMaterial = new THREE.MeshStandardMaterial({ 
        color: 0xffffff,
        transparent: true,
        emissive: 0xf0f0f0,
        emissiveIntensity: 0.1,
        shininess: 10
    });
    
    // 创建更自然的云朵形状函数
    function createCloud(positionX, positionY, positionZ, size, density) {
        const cloudParts = [];
        
        // 使用不规则的球体组合创建云朵形状
        for (let i = 0; i < density; i++) {
            // 随机大小和位置偏移
            const partSize = size * (Math.random() * 0.4 + 0.6);
            const offsetX = (Math.random() - 0.5) * size * 1.5;
            const offsetY = (Math.random() - 0.5) * size * 1.2;
            const offsetZ = (Math.random() - 0.5) * size * 1.5;
            
            // 使用更多的分段使球体更平滑
            const geometry = new THREE.SphereGeometry(partSize, 12, 12);
            const cloudPart = new THREE.Mesh(geometry, cloudMaterial);
            
            // 设置位置
            cloudPart.position.set(
                positionX + offsetX,
                positionY + offsetY,
                positionZ + offsetZ
            );
            
            scene.add(cloudPart);
            clouds.push(cloudPart);
            cloudParts.push(cloudPart);
        }
        
        return cloudParts;
    }
    
    // 创建几朵不同形状和大小的云
    createCloud(-5, 3, -2, 1.2, 15); // 大云朵
    createCloud(0, 2.5, -1, 0.9, 12); // 中等云朵
    createCloud(4, 3.5, -3, 1.0, 13); // 中等云朵
    createCloud(-2, 2, -3, 0.8, 10); // 小云朵
}

// 动态生成云朵
function generateCloud() {
    // 使用与createClouds相同的材质
    const cloudMaterial = new THREE.MeshStandardMaterial({ 
        color: 0xffffff,
        transparent: true,
        emissive: 0xf0f0f0,
        emissiveIntensity: 0.1,
        shininess: 10
    });
    
    // 创建云的函数
    function createCloud(positionX, positionY, positionZ, size, density) {
        const cloudParts = [];
        
        // 使用不规则的球体组合创建云朵形状
        for (let i = 0; i < density; i++) {
            // 随机大小和位置偏移
            const partSize = size * (Math.random() * 0.4 + 0.6);
            const offsetX = (Math.random() - 0.5) * size * 1.5;
            const offsetY = (Math.random() - 0.5) * size * 1.2;
            const offsetZ = (Math.random() - 0.5) * size * 1.5;
            
            // 使用更多的分段使球体更平滑
            const geometry = new THREE.SphereGeometry(partSize, 12, 12);
            const cloudPart = new THREE.Mesh(geometry, cloudMaterial);
            
            // 设置位置
            cloudPart.position.set(
                positionX + offsetX,
                positionY + offsetY,
                positionZ + offsetZ
            );
            
            scene.add(cloudPart);
            clouds.push(cloudPart);
            cloudParts.push(cloudPart);
        }
        
        return cloudParts;
    }
    
    // 在右侧随机位置生成新云朵
    const positionX = 15; // 从右侧屏幕外生成
    const positionY = 2 + Math.random() * 3; // Y轴位置在2到5之间
    const positionZ = -5 + Math.random() * 10; // Z轴位置在-5到5之间
    const size = 0.7 + Math.random() * 0.8; // 随机大小
    const density = 8 + Math.floor(Math.random() * 8); // 随机密度
    
    createCloud(positionX, positionY, positionZ, size, density);
}

// 创建障碍物
function createObstacle() {
    const obstacleWidth = Math.random() * 0.8 + 0.3; // 增加障碍物宽度范围
    const obstacleHeight = Math.random() * 1.2 + 0.5; // 增加障碍物高度范围
    const obstacleDepth = Math.random() * 0.8 + 0.3; // 增加障碍物深度范围
    
    const obstacleGeometry = new THREE.BoxGeometry(obstacleWidth, obstacleHeight, obstacleDepth);
    const obstacleMaterial = new THREE.MeshStandardMaterial({ color: 0xFFD700 });
    const obstacle = new THREE.Mesh(obstacleGeometry, obstacleMaterial);
    
    // 将障碍物生成位置调整到北边（x轴正方向），x轴设为5（稍微远离玩家前方，让玩家有足够反应时间）
    // z轴范围从-4到4，进一步加宽障碍物生成范围，增加游戏难度
    obstacle.position.set(5, obstacleHeight / 2, Math.random() * 8 - 4);
    obstacle.castShadow = true;
    
    scene.add(obstacle);
    obstacles.push(obstacle);
}

// 创建敌人
function createEnemy() {
    // 创建敌人主体
    const enemyGeometry = new THREE.BoxGeometry(0.5, 0.5, 0.5);
    const enemyMaterial = new THREE.MeshStandardMaterial({ color: 0xFF0000 });
    const enemy = new THREE.Mesh(enemyGeometry, enemyMaterial);
    
    // 生成位置：x轴正方向，z轴随机，y轴高度在2-5之间
    const x = 5;
    const z = Math.random() * 8 - 4;
    const y = 2 + Math.random() * 3;
    enemy.position.set(x, y, z);
    enemy.castShadow = true;
    
    // 创建敌人血量文本
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 32;
    const context = canvas.getContext('2d');
    context.font = '24px Arial';
    context.fillStyle = 'white';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText('2', 32, 16);
    
    const texture = new THREE.CanvasTexture(canvas);
    const textGeometry = new THREE.PlaneGeometry(0.5, 0.25);
    const textMaterial = new THREE.MeshBasicMaterial({ 
        map: texture, 
        transparent: true,
        side: THREE.DoubleSide 
    });
    const textMesh = new THREE.Mesh(textGeometry, textMaterial);
    textMesh.position.set(0, 0.4, 0);
    enemy.add(textMesh);
    
    scene.add(enemy);
    
    // 存储敌人信息
    enemies.push({
        mesh: enemy,
        health: 2,
        textMesh: textMesh,
        canvas: canvas,
        context: context,
        rotationSpeed: 0.01 + Math.random() * 0.01,
        verticalSpeed: 0.01 + Math.random() * 0.01,
        verticalDirection: Math.random() > 0.5 ? 1 : -1,
        verticalTarget: y,
        lastShootTime: 0,
        shootInterval: 2000 + Math.random() * 3000,
        isDying: false,
        deathTime: 0
    });
}

// 更新玩家
function updatePlayer() {
    // 重置方向
    playerDirection.set(0, 0, 0);
    
    // 将相机Yaw角度转换为弧度
    const yawRad = cameraYaw * Math.PI / 180;
    
    // 基于相机Yaw角度计算移动方向向量
    const forwardDirection = new THREE.Vector3(
        Math.sin(yawRad), // X分量
        0,                 // Y分量设为0，保持水平移动
        -Math.cos(yawRad)  // Z分量
    );
    forwardDirection.normalize();
    
    // 计算右侧方向（与前方向垂直）
    const rightDirection = new THREE.Vector3(
        Math.sin(yawRad + Math.PI/2), // X分量，向前方向旋转90度
        0,
        -Math.cos(yawRad + Math.PI/2)  // Z分量，向前方向旋转90度
    );
    rightDirection.normalize();
    
    // 基于键位映射的移动控制 - 完全基于相机朝向
        if (keys[keyBindings.forward] || keys['ArrowUp']) playerDirection.add(forwardDirection); // 向前
        if (keys[keyBindings.backward] || keys['ArrowDown']) playerDirection.sub(forwardDirection); // 向后
        if (keys[keyBindings.left] || keys['ArrowLeft']) playerDirection.sub(rightDirection); // 向左
        if (keys[keyBindings.right] || keys['ArrowRight']) playerDirection.add(rightDirection); // 向右
    
    // 归一化方向向量
    playerDirection.normalize();
    
    // 应用移动
    player.position.x += playerDirection.x * playerSpeed;
    player.position.z += playerDirection.z * playerSpeed;
    
    // 取消空气墙限制，允许玩家自由移动
    
    // 检查玩家是否在平台范围内（平台大小为20x10，中心在原点）
    const onGround = player.position.x >= -10 && player.position.x <= 10 && player.position.z >= -5 && player.position.z <= 5;
    
    // 应用重力
    playerVelocity.y -= gravity;
    
    // 跳跃逻辑 - 只有在平台上才能跳跃
    if (jumpPressed && player.position.y <= 0.5 && onGround) {
        playerVelocity.y = jumpPower;
        jumpPressed = false;
    }
    
    // 更新玩家位置
    player.position.y += playerVelocity.y;
    
    // 处理玩家状态
    if (player.position.y < 0.5) {
        if (onGround) {
            // 玩家在平台范围内，阻止掉落
            player.position.y = 0.5;
            playerVelocity.y = 0;
        } else {
            // 玩家离开平台，允许掉落
            // 当玩家掉落超过1米时游戏结束
            if (player.position.y < -0.5) {
                setGameOver();
                return;
            }
        }
    }
    
    // 更新第三人称相机位置
    updateCamera();
}

// 更新障碍物
function updateAmmoPickups() {
  // 更新所有弹药补给方块的位置
  for (let i = ammoPickups.length - 1; i >= 0; i--) {
    const pickup = ammoPickups[i];
    
    // 向左移动
    pickup.position.x -= gameSpeed;
    
    // 检查是否超出边界
    if (pickup.position.x < -5) {
      scene.remove(pickup);
      ammoPickups.splice(i, 1);
    }
    
    // 检查与玩家的碰撞
    if (checkCollision(player, pickup)) {
      // 增加子弹数量（10发），但不超过上限
      totalAmmo = Math.min(totalAmmo + 10, 100);
      updateAmmoDisplay(); // 更新弹药显示
      
      // 移除弹药补给方块
      scene.remove(pickup);
      ammoPickups.splice(i, 1);
    }
  }
}

// 创建弹药补给方块
function createAmmoPickup() {
  const pickupGeometry = new THREE.BoxGeometry(0.5, 0.5, 0.5);
  const pickupMaterial = new THREE.MeshStandardMaterial({ color: 0x0000FF }); // 蓝色方块
  const pickup = new THREE.Mesh(pickupGeometry, pickupMaterial);
  
  // 随机位置生成
  pickup.position.set(5, 0.25, Math.random() * 5 - 2.5);
  pickup.castShadow = true;
  
  scene.add(pickup);
  ammoPickups.push(pickup);
}

function updateObstacles() {
    obstacles.forEach((obstacle, index) => {
        // 移动障碍物
        obstacle.position.x -= gameSpeed;
        
        // 移除超出屏幕的障碍物
        if (obstacle.position.x < -5) {
            scene.remove(obstacle);
            obstacles.splice(index, 1);
            score += 10;
            updateScore();
        }
        
        // 检测碰撞
        if (checkCollision(player, obstacle)) {
            setGameOver();
        }
    });
}

// 更新敌人
function updateEnemies() {
    const currentTime = Date.now();
    
    for (let i = enemies.length - 1; i >= 0; i--) {
        const enemy = enemies[i];
        
        // 如果敌人正在死亡过程中
        if (enemy.isDying) {
            // 敌人掉落
            enemy.mesh.position.y -= 0.05;
            
            // 检查是否掉落到平台
            if (enemy.mesh.position.y <= 0.5) {
                // 从场景中移除敌人
                scene.remove(enemy.mesh);
                enemies.splice(i, 1);
            }
            continue;
        }
        
        // 移动敌人
        enemy.mesh.position.x -= gameSpeed;
        
        // 敌人旋转
        enemy.mesh.rotation.y += enemy.rotationSpeed;
        
        // 敌人上下移动
        enemy.verticalTarget += enemy.verticalDirection * enemy.verticalSpeed;
        // 限制高度范围
        if (enemy.verticalTarget > 5) {
            enemy.verticalDirection = -1;
            enemy.verticalTarget = 5;
        } else if (enemy.verticalTarget < 2) {
            enemy.verticalDirection = 1;
            enemy.verticalTarget = 2;
        }
        // 平滑移动到目标高度
        enemy.mesh.position.y += (enemy.verticalTarget - enemy.mesh.position.y) * 0.05;
        
        // 移除超出屏幕的敌人
        if (enemy.mesh.position.x < -5) {
            scene.remove(enemy.mesh);
            enemies.splice(i, 1);
            continue;
        }
        
        // 敌人攻击
        if (currentTime - enemy.lastShootTime > enemy.shootInterval) {
            enemy.lastShootTime = currentTime;
            enemyShoot(enemy);
        }
    }
}

// 敌人射击
function enemyShoot(enemy) {
    // 创建敌人子弹
    const bulletGeometry = new THREE.SphereGeometry(0.03, 16, 16);
    const bulletMaterial = new THREE.MeshStandardMaterial({ 
        color: 0xFF4500, // 橙红色子弹
        emissive: 0xFF4500,
        emissiveIntensity: 0.5
    });
    const bullet = new THREE.Mesh(bulletGeometry, bulletMaterial);
    bullet.castShadow = true;
    
    // 计算射击方向（朝向玩家）
    const direction = new THREE.Vector3(
        player.position.x - enemy.mesh.position.x,
        player.position.y + 0.5 - enemy.mesh.position.y,
        player.position.z - enemy.mesh.position.z
    );
    direction.normalize();
    
    // 设置子弹位置
    bullet.position.copy(enemy.mesh.position);
    bullet.position.add(direction.clone().multiplyScalar(0.3));
    
    // 添加子弹到场景
    scene.add(bullet);
    
    // 存储敌人子弹信息
    enemyBullets.push({
        mesh: bullet,
        direction: direction.clone(),
        speed: 0.15
    });
}

// 更新敌人子弹
function updateEnemyBullets() {
    for (let i = enemyBullets.length - 1; i >= 0; i--) {
        const bullet = enemyBullets[i];
        
        // 移动子弹
        const movement = bullet.direction.clone().multiplyScalar(bullet.speed);
        bullet.mesh.position.add(movement);
        
        // 检查子弹是否超出边界
        if (Math.abs(bullet.mesh.position.x) > 20 || 
            Math.abs(bullet.mesh.position.z) > 20 ||
            bullet.mesh.position.y < 0) {
            scene.remove(bullet.mesh);
            enemyBullets.splice(i, 1);
            continue;
        }
        
        // 检查子弹与玩家的碰撞
        if (checkCollision(bullet.mesh, player)) {
            // 玩家被击中，游戏结束
            setGameOver();
            // 移除子弹
            scene.remove(bullet.mesh);
            enemyBullets.splice(i, 1);
            continue;
        }
    }
}

// 设置游戏结束
function setGameOver() {
    gameOver = true;
    const gameOverElement = document.getElementById('gameOver');
    if (gameOverElement) {
        gameOverElement.style.display = 'block';
        const finalScoreElement = document.getElementById('finalScore');
        if (finalScoreElement) finalScoreElement.textContent = score;
        const restartPromptElement = document.getElementById('restartPrompt');
        if (restartPromptElement) restartPromptElement.textContent = '按 0 键重新开始';
    }
}

// 3D碰撞检测
function checkCollision(obj1, obj2) {
    const box1 = new THREE.Box3().setFromObject(obj1);
    const box2 = new THREE.Box3().setFromObject(obj2);
    return box1.intersectsBox(box2);
}

// 更新分数
function updateScore() {
    document.getElementById('score').textContent = score;
    
    // 根据分数逐渐增加每次生成的障碍物数量，而不是增加速度
    // 每增加100分，增加一次生成的障碍物数量，但最多增加到5个
    const newObstaclesCount = Math.min(Math.floor(score / 100) + 1, 5);
    if (newObstaclesCount > obstaclesPerGeneration) {
        obstaclesPerGeneration = newObstaclesCount;
    }
}

// 更新子弹显示
function updateAmmoDisplay() {
    // 直接更新HTML中已有的弹药显示元素
    const ammoElement = document.getElementById('ammo');
    const maxAmmoElement = document.getElementById('maxAmmo');
    
    if (ammoElement && maxAmmoElement) {
        // 显示当前弹夹剩余弹药数和背包总剩余弹药数
        // HTML中已经有/作为分隔符在两个span之间
        ammoElement.textContent = currentAmmo;
        maxAmmoElement.textContent = totalAmmo;
    }
}

// 换弹函数
function reload() {
    if (gameOver || isReloading || currentAmmo >= maxAmmoPerClip || totalAmmo <= 0) return;
    
    isReloading = true;
    
    // 模拟换弹延迟
    setTimeout(() => {
        const ammoNeeded = maxAmmoPerClip - currentAmmo;
        const ammoToReload = Math.min(ammoNeeded, totalAmmo);
        
        currentAmmo += ammoToReload;
        totalAmmo -= ammoToReload;
        
        isReloading = false;
        
        // 更新子弹显示
        updateAmmoDisplay();
    }, 1000); // 1秒换弹时间
}

// 更新相机位置为第一人称视角
function updateCamera() {
    // 相机位置与玩家位置一致，降低高度以符合要求
    camera.position.x = player.position.x;
    camera.position.y = player.position.y + 0.78; // 将相机高度降低2cm（从0.8改为0.78）
    camera.position.z = player.position.z;
    
    // 根据yaw和pitch角度计算相机朝向
    const yawRad = cameraYaw * Math.PI / 180;
    const pitchRad = cameraPitch * Math.PI / 180;
    
    // 计算相机朝向向量
    const targetX = player.position.x + Math.sin(yawRad) * Math.cos(pitchRad);
    const targetY = player.position.y + 0.8 + Math.sin(pitchRad);
    const targetZ = player.position.z - Math.cos(yawRad) * Math.cos(pitchRad);
    
    // 设置相机朝向
    camera.lookAt(targetX, targetY, targetZ);
}

// 射击函数
function shoot() {
    if (gameOver || isReloading || currentAmmo <= 0) return;
    
    // 创建子弹 - 增加大小以确保可见性
    const bulletGeometry = new THREE.SphereGeometry(0.05, 16, 16);
    const bulletMaterial = new THREE.MeshStandardMaterial({ 
        color: 0xffff00, // 使用黄色以提高可见性
        emissive: 0xff8800,
        emissiveIntensity: 0.5
    });
    const bullet = new THREE.Mesh(bulletGeometry, bulletMaterial);
    bullet.castShadow = true; // 启用阴影以增强视觉效果
    
    // 使用相机的getWorldDirection方法获取精确的朝向，确保子弹沿玩家视角方向发射
    const direction = new THREE.Vector3();
    camera.getWorldDirection(direction);
    direction.normalize();
    
    // 将子弹放在相机前方稍远处，避免与玩家碰撞
    bullet.position.copy(camera.position);
    bullet.position.add(direction.clone().multiplyScalar(0.4)); // 稍微增加发射距离
    
    // 添加子弹到场景
    scene.add(bullet);
    
    // 存储子弹信息，包括位置、方向和速度
    bullets.push({
        mesh: bullet,
        direction: direction.clone(),
        speed: 0.3 // 提高子弹速度
    });
    
    // 减少当前弹夹中的子弹
    currentAmmo--;
    
    // 更新子弹显示
    updateAmmoDisplay();
}

// 更新云朵
function updateClouds() {
    // 更新所有云朵的位置，让它们向左移动
    for (let i = clouds.length - 1; i >= 0; i--) {
        const cloud = clouds[i];
        
        // 向左移动，但速度比障碍物慢一些
        cloud.position.x -= gameSpeed * 0.3; // 云的移动速度是障碍物的30%
        
        // 检查是否超出边界，移除超出的云朵
        if (cloud.position.x < -10) {
            scene.remove(cloud);
            clouds.splice(i, 1);
        }
    }
}

// 更新游戏
function update() {
    if (!gameOver) {
        // 键盘控制视角
        if (cameraControlMode === 'keyboard') {
            if (keys['ArrowUp']) {
                cameraPitch += cameraRotationSpeed * 100; // 视角往上移动
            }
            if (keys['ArrowDown']) {
                cameraPitch -= cameraRotationSpeed * 100; // 视角往下移动
            }
            if (keys['ArrowLeft']) {
                cameraYaw -= cameraRotationSpeed * 100; // 视角往左移动
            }
            if (keys['ArrowRight']) {
                cameraYaw += cameraRotationSpeed * 100; // 视角往右移动
            }
            
            // 限制垂直视角范围
            cameraPitch = Math.max(-89, Math.min(89, cameraPitch));
        }
        
        updatePlayer();
        updateObstacles();
  updateAmmoPickups();
  updateEnemies();
  updateEnemyBullets();
  updateClouds();
  updateScore();
        
        // 随机生成新障碍物，根据分数增加生成数量
        if (Math.random() < 0.01) {
            // 根据当前设置的每次生成数量，创建多个障碍物
            // 为了避免一次性生成太多导致游戏难度突变，使用随机系数逐渐增加
            const actualGenerationCount = Math.min(
                obstaclesPerGeneration,
                1 + Math.floor(Math.random() * obstaclesPerGeneration)
            );
            
            for (let i = 0; i < actualGenerationCount; i++) {
                // 稍微延迟生成每个障碍物，避免完全重叠
                setTimeout(() => {
                    if (!gameOver) {
                        // 1:20:3的比例生成蓝色方块（弹药补给）、黄色方块（障碍物）和红色方块（敌人）
                        // 敌人数量限制：最多10个，少于或等于3个时才能生成
                        const rand = Math.random();
                        if (rand < 1/(1+20+3)) {
                            createAmmoPickup();
                        } else if (rand < (1+3)/(1+20+3) && enemies.length < 10 && enemies.length <= 3) {
                            createEnemy();
                        } else {
                            createObstacle();
                        }
                    }
                }, i * 200); // 每个障碍物间隔200毫秒生成
            }
        }
        
        // 更新云朵虚化效果：根据距离相机的远近调整透明度
        clouds.forEach(cloud => {
            // 计算云朵到相机的距离
            const distance = camera.position.distanceTo(cloud.position);
            // 距离越近，透明度越高（越虚化）；距离越远，透明度越低（越清晰）
            // 设置距离阈值：距离小于5时开始虚化，距离小于2时完全虚化
            if (distance < 2) {
                cloud.material.opacity = 0.3; // 最虚化（半透明）
            } else if (distance < 5) {
                // 线性变化，距离2到5之间透明度从0.3增加到1
                cloud.material.opacity = 0.3 + (distance - 2) / 3 * 0.7;
            } else {
                cloud.material.opacity = 1; // 最远时完全不透明（最清晰）
            }
        });
        
        // 动态生成新云朵
        const currentTime = Date.now();
        if (currentTime - lastCloudGenerationTime > cloudGenerationInterval) {
            // 50%的概率生成新云朵
            if (Math.random() < 0.5) {
                generateCloud();
            }
            lastCloudGenerationTime = currentTime;
        }
        
        // 更新子弹位置和碰撞检测
        for (let i = bullets.length - 1; i >= 0; i--) {
            const bullet = bullets[i];
            
            // 移动子弹 - 先克隆方向向量再缩放，避免修改原始方向向量
            const movement = bullet.direction.clone().multiplyScalar(bullet.speed);
            bullet.mesh.position.add(movement);
            
            // 检查子弹是否超出边界，移除超出边界的子弹
            if (Math.abs(bullet.mesh.position.x) > 20 || 
                Math.abs(bullet.mesh.position.z) > 20 ||
                bullet.mesh.position.y < 0) {
                scene.remove(bullet.mesh);
                bullets.splice(i, 1);
                continue;
            }
            
            // 检查子弹与障碍物的碰撞
            for (let j = obstacles.length - 1; j >= 0; j--) {
                const obstacle = obstacles[j];
                if (checkCollision(bullet.mesh, obstacle)) {
                    // 移除障碍物
                    scene.remove(obstacle);
                    obstacles.splice(j, 1);
                    
                    // 移除子弹
                    scene.remove(bullet.mesh);
                    bullets.splice(i, 1);
                    
                    // 增加分数
                    score += 1;
                    updateScore();
                    
                    break;
                }
            }
            
            // 检查子弹与敌人的碰撞
            for (let j = enemies.length - 1; j >= 0; j--) {
                const enemy = enemies[j];
                // 只攻击未死亡的敌人
                if (!enemy.isDying && checkCollision(bullet.mesh, enemy.mesh)) {
                    // 敌人受伤
                    enemy.health--;
                    
                    // 更新敌人血量显示
                    enemy.context.clearRect(0, 0, enemy.canvas.width, enemy.canvas.height);
                    enemy.context.fillText(enemy.health, 32, 16);
                    enemy.textMesh.material.map.needsUpdate = true;
                    
                    // 移除子弹
                    scene.remove(bullet.mesh);
                    bullets.splice(i, 1);
                    
                    // 检查敌人是否死亡
                    if (enemy.health <= 0) {
                        // 标记敌人为死亡状态
                        enemy.isDying = true;
                        enemy.deathTime = Date.now();
                        
                        // 增加分数
                        score += 5;
                        updateScore();
                    }
                    
                    break;
                }
            }
        }
    }
}

// 渲染游戏
function render() {
    renderer.render(scene, camera);
}

// 游戏循环
function gameLoop() {
    if (gameStarted) {
        update();
    }
    render();
    animationId = requestAnimationFrame(gameLoop);
}

// 事件监听
function initEventListeners() {
    // 键盘事件
    document.addEventListener('keydown', (e) => {
        keys[e.code] = true;
        if (e.code === keyBindings.jump) {
            e.preventDefault();
            jumpPressed = true;
        }
        // 按下换弹键换弹或重新开始游戏
        if (e.code === keyBindings.reload) {
            if (gameOver) {
                restartGame();
            } else {
                reload();
            }
        }
        // 按下射击键
        if (e.code === keyBindings.shoot && !gameOver) {
            shoot();
        }
        // 按下数字0键重新开始游戏
        if (e.code === 'Digit0') {
            restartGame();
        }
        // 按下ESC键返回主菜单
        if (e.code === 'Escape') {
            showMainMenu();
        }
    });
    
    // 鼠标按键事件处理
    canvas.addEventListener('mousedown', (e) => {
        // 处理射击键
        if (keyBindings.shoot === 'MouseLeft' && e.button === 0) {
            shoot();
        } else if (keyBindings.shoot === 'MouseMiddle' && e.button === 1) {
            shoot();
        } else if (keyBindings.shoot === 'MouseRight' && e.button === 2) {
            shoot();
        }
        
        // 处理其他按键绑定
        const buttonMap = {
            0: 'MouseLeft',
            1: 'MouseMiddle',
            2: 'MouseRight'
        };
        const buttonName = buttonMap[e.button];
        
        if (buttonName) {
            if (keyBindings.jump === buttonName && !gameOver) {
                jumpPressed = true;
            }
            if (keyBindings.reload === buttonName && !gameOver) {
                reload();
            }
            // 可以在这里添加其他鼠标按键的处理
        }
    });
    
    // 鼠标移动控制相机旋转（仅在鼠标控制模式下生效）
    canvas.addEventListener('mousedown', (e) => {
        if (cameraControlMode === 'mouse') {
            isMouseDown = true;
            previousMouseX = e.clientX;
            previousMouseY = e.clientY;
            // 锁定鼠标
            canvas.requestPointerLock = canvas.requestPointerLock ||
                                       canvas.mozRequestPointerLock ||
                                       canvas.webkitRequestPointerLock;
            canvas.requestPointerLock();
        }
    });
    
    document.addEventListener('mousemove', (e) => {
        if (cameraControlMode === 'mouse' && (isMouseDown || document.pointerLockElement === canvas)) {
            const movementX = e.movementX || 0;
            const movementY = e.movementY || 0;
            
            // 水平旋转（左右）
            cameraYaw += movementX * mouseSensitivity;
            
            // 垂直旋转（上下），限制在-85到85度之间，避免过度旋转
            cameraPitch -= movementY * mouseSensitivity;
            cameraPitch = Math.max(-85, Math.min(85, cameraPitch));
        }
    });
    
    document.addEventListener('mouseup', () => {
        isMouseDown = false;
    });
    
    // 处理指针解锁
    document.addEventListener('pointerlockchange', () => {
        if (document.pointerLockElement !== canvas) {
            isMouseDown = false;
        }
    });
    
    document.addEventListener('mozpointerlockchange', () => {
        if (document.mozPointerLockElement !== canvas) {
            isMouseDown = false;
        }
    });
    
    document.addEventListener('webkitpointerlockchange', () => {
        if (document.webkitPointerLockElement !== canvas) {
            isMouseDown = false;
        }
    });
    
    document.addEventListener('keyup', (e) => {
        keys[e.code] = false;
    });
    
    // 触摸事件（移动端支持）
    canvas.addEventListener('touchstart', (e) => {
        e.preventDefault();
        jumpPressed = true;
    });
}

// 重新开始游戏
function restartGame() {
    // 重置游戏状态
    gameOver = false;
    score = 0;
    // 根据难度设置游戏速度
    switch(difficulty) {
        case 'easy':
            gameSpeed = 0.01;
            break;
        case 'normal':
            gameSpeed = 0.015;
            break;
        case 'hard':
            gameSpeed = 0.02;
            break;
    }
    // 重置子弹系统
    currentAmmo = maxAmmoPerClip;
    totalAmmo = 40;
    isReloading = false;
    
    // 重置相机旋转状态
    cameraYaw = 0;
    cameraPitch = 0;
    isMouseDown = false;
    // 重置相机位置和朝向到北边（x轴正方向）
    camera.position.set(0, 1.2, 0);
    camera.lookAt(10, 1.2, 0);
    
    // 移除所有子弹
    bullets.forEach(bullet => scene.remove(bullet.mesh));
    bullets = [];
    
    // 移除所有敌人子弹
    enemyBullets.forEach(bullet => scene.remove(bullet.mesh));
    enemyBullets = [];
    
    // 清除现有障碍物
    obstacles.forEach(obstacle => {
    scene.remove(obstacle);
  });
  obstacles = [];
  
  // 清除弹药补给方块
  ammoPickups.forEach(pickup => {
    scene.remove(pickup);
  });
  ammoPickups = [];
  
  // 清除敌人
  enemies.forEach(enemy => scene.remove(enemy.mesh));
  enemies = [];
  
  lastCloudGenerationTime = Date.now();
    
    // 重置玩家位置
    player.position.set(0, 0.5, 0);
    playerVelocity.set(0, 0, 0);
    
    // 重置相机位置
    camera.position.set(0, 1.2, 0);
    camera.lookAt(10, 1.2, 0);
    
    // 重置UI
    updateScore();
    document.getElementById('gameOver').style.display = 'none';
    updateAmmoDisplay();
    
    // 如果游戏已经停止，重新启动
    if (animationId) {
        cancelAnimationFrame(animationId);
    }
    gameLoop();
}

// 初始化游戏
function init() {
    initThreeJS();
    initEventListeners();
    // 显示初始弹药数量
    updateAmmoDisplay();
    // 显示主界面
    document.getElementById('mainMenu').style.display = 'block';
    document.getElementById('settingsMenu').style.display = 'none';
    document.getElementById('gameOver').style.display = 'none';
    gameLoop();
}

// 启动游戏
init();