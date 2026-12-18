(function (global) {
  const App = (global.SupplyApp = global.SupplyApp || {});

  App.CATEGORIES = [
    { id: 'cat-1', code: '一', name: '書寫與標記類' },
    { id: 'cat-2', code: '二', name: '公文與歸檔類' },
    { id: 'cat-3', code: '三', name: '裝訂、裁切與黏貼類' },
    { id: 'cat-4', code: '四', name: '紙品、印刷與教務考務類' },
    { id: 'cat-5', code: '五', name: '資訊周邊與設備耗材類' },
    { id: 'cat-6', code: '六', name: '辦公、教室與教學設備類' },
  ];

  App.DEPARTMENTS = [
    '教學組',
    '註冊組',
    '設備組',
    '資訊組',
    '幹事/其他',
  ];

  App.DEFAULT_STAFF = [
    { id: 'staff-01', department: '教務處', title: '教務主任', name: '郭人豪' },
    { id: 'staff-02', department: '教務處', title: '教學組長', name: '陳泊旭' },
    { id: 'staff-03', department: '教務處', title: '註冊組長', name: '陳淑如' },
    { id: 'staff-04', department: '教務處', title: '設備組長', name: '薛朝昇' },
    { id: 'staff-05', department: '教務處', title: '資訊組長', name: '王朝葦' },
    { id: 'staff-06', department: '教務處', title: '課研組長', name: '黃裕文' },
    { id: 'staff-07', department: '教務處', title: '副組長', name: '趙彩杏' },
    { id: 'staff-08', department: '教務處', title: '資訊秘書', name: '林麗香' },
    { id: 'staff-09', department: '教務處', title: '系統師', name: '桑愷婕' },
    { id: 'staff-10', department: '教務處', title: '註冊協辦', name: '盧國峯' },
    { id: 'staff-11', department: '教務處', title: '教學協辦', name: '葉育玲' },
    { id: 'staff-12', department: '教務處', title: '設備協辦', name: '鄭士鴻' },
    { id: 'staff-13', department: '教務處', title: '教學幹事', name: '教學幹事' },
    { id: 'staff-14', department: '教務處', title: '註冊幹事', name: '註冊幹事' },
  ];

  App.DEFAULT_SETTINGS = {
    directorEmail: 'director.academic@gmail.com',
    backupAdminEmails: [],
    academicYear: '115',
    semester: '1',
    deadline: '12 月 21 日(一)',
    organizationTitle: '教務處行政人員文具、耗材暨設備採購需求登記表',
    staffList: App.DEFAULT_STAFF.map((s) => ({ ...s })),
    firebaseConfig: {
      apiKey: '',
      authDomain: '',
      projectId: '',
      storageBucket: '',
      messagingSenderId: '',
      appId: '',
    },
  };

  App.DEFAULT_ITEMS = [
    // 一、書寫與標記類（14 項）
    { id: 'item-01', categoryId: 'cat-1', name: '原子筆', specHint: '藍／黑／紅；0.38／0.5／0.7 mm', unit: '支', stock: 24, minStock: 10, active: true },
    { id: 'item-02', categoryId: 'cat-1', name: '原子筆替芯', specHint: '顏色、粗細及筆款', unit: '支', stock: 20, minStock: 10, active: true },
    { id: 'item-03', categoryId: 'cat-1', name: '中性筆／鋼珠筆', specHint: '顏色及粗細', unit: '支', stock: 15, minStock: 8, active: true },
    { id: 'item-04', categoryId: 'cat-1', name: '自動鉛筆', specHint: '0.5／0.7 mm', unit: '支', stock: 10, minStock: 5, active: true },
    { id: 'item-05', categoryId: 'cat-1', name: '自動鉛筆芯', specHint: 'HB／2B；粗細', unit: '盒', stock: 8, minStock: 5, active: true },
    { id: 'item-06', categoryId: 'cat-1', name: '木頭鉛筆', specHint: 'HB／2B（考務備用）', unit: '支', stock: 36, minStock: 20, active: true },
    { id: 'item-07', categoryId: 'cat-1', name: '橡皮擦', specHint: '一般／考務用', unit: '個', stock: 18, minStock: 10, active: true },
    { id: 'item-08', categoryId: 'cat-1', name: '螢光筆', specHint: '黃／粉／綠等', unit: '支', stock: 12, minStock: 6, active: true },
    { id: 'item-09', categoryId: 'cat-1', name: '油性奇異筆', specHint: '單頭／雙頭；黑／紅', unit: '支', stock: 10, minStock: 5, active: true },
    { id: 'item-10', categoryId: 'cat-1', name: '白板筆', specHint: '黑／藍／紅；粗細', unit: '支', stock: 16, minStock: 8, active: true },
    { id: 'item-11', categoryId: 'cat-1', name: '修正帶', specHint: '寬度及長度', unit: '個', stock: 12, minStock: 6, active: true },
    { id: 'item-12', categoryId: 'cat-1', name: '便利貼（N 次貼）', specHint: '尺寸、顏色', unit: '本', stock: 15, minStock: 6, active: true },
    { id: 'item-13', categoryId: 'cat-1', name: '索引標籤貼', specHint: '可書寫／透明；顏色', unit: '包', stock: 10, minStock: 5, active: true },
    { id: 'item-14', categoryId: 'cat-1', name: '削鉛筆機', specHint: '手動／電動；考務備用', unit: '台', stock: 2, minStock: 1, active: true },

    // 二、公文與歸檔類（10 項）
    { id: 'item-15', categoryId: 'cat-2', name: 'L 型透明資料夾', specHint: 'A4；厚度', unit: '個', stock: 50, minStock: 20, active: true },
    { id: 'item-16', categoryId: 'cat-2', name: 'U 型文件套／文件袋', specHint: 'A4／A3；開口形式', unit: '個', stock: 30, minStock: 15, active: true },
    { id: 'item-17', categoryId: 'cat-2', name: '強力夾', specHint: 'A4；公文整理用', unit: '個', stock: 12, minStock: 5, active: true },
    { id: 'item-18', categoryId: 'cat-2', name: '寫字板夾', specHint: 'A4；巡堂、監考用', unit: '個', stock: 10, minStock: 5, active: true },
    { id: 'item-19', categoryId: 'cat-2', name: '風琴夾', specHint: 'A4；分層數', unit: '個', stock: 6, minStock: 3, active: true },
    { id: 'item-20', categoryId: 'cat-2', name: '拉鍊文件袋', specHint: 'A4／B5；材質', unit: '個', stock: 15, minStock: 5, active: true },
    { id: 'item-21', categoryId: 'cat-2', name: '檔案盒／文件收納盒', specHint: '尺寸、背寬', unit: '個', stock: 10, minStock: 4, active: true },
    { id: 'item-22', categoryId: 'cat-2', name: '長尾夾', specHint: '大／中／小', unit: '盒', stock: 12, minStock: 5, active: true },
    { id: 'item-23', categoryId: 'cat-2', name: '迴紋針', specHint: '大／小', unit: '盒', stock: 10, minStock: 5, active: true },
    { id: 'item-24', categoryId: 'cat-2', name: '筆記本／行政紀錄簿', specHint: 'A4／B5／A5', unit: '本', stock: 12, minStock: 5, active: true },

    // 三、裝訂、裁切與黏貼類（18 項）
    { id: 'item-25', categoryId: 'cat-3', name: '釘書機', specHint: '10 號／3 號', unit: '台', stock: 6, minStock: 3, active: true },
    { id: 'item-26', categoryId: 'cat-3', name: '釘書針', specHint: '10 號／3 號', unit: '盒', stock: 20, minStock: 8, active: true },
    { id: 'item-27', categoryId: 'cat-3', name: '重型釘書機', specHint: '裝訂張數及針型', unit: '台', stock: 2, minStock: 1, active: true },
    { id: 'item-28', categoryId: 'cat-3', name: '重型釘書針', specHint: '請註明釘書機型號', unit: '盒', stock: 5, minStock: 2, active: true },
    { id: 'item-29', categoryId: 'cat-3', name: '拔釘器', specHint: '一般／重型', unit: '個', stock: 6, minStock: 3, active: true },
    { id: 'item-30', categoryId: 'cat-3', name: '打孔機', specHint: '單孔／雙孔；張數', unit: '台', stock: 4, minStock: 2, active: true },
    { id: 'item-31', categoryId: 'cat-3', name: '美工刀', specHint: '大／小；刀片寬度', unit: '支', stock: 8, minStock: 4, active: true },
    { id: 'item-32', categoryId: 'cat-3', name: '剪刀', specHint: '一般／事務用', unit: '支', stock: 8, minStock: 4, active: true },
    { id: 'item-33', categoryId: 'cat-3', name: '裁切墊', specHint: 'A4／A3', unit: '片', stock: 3, minStock: 1, active: true },
    { id: 'item-34', categoryId: 'cat-3', name: '透明膠帶', specHint: '寬度、長度', unit: '捲', stock: 12, minStock: 5, active: true },
    { id: 'item-35', categoryId: 'cat-3', name: '封箱膠帶', specHint: '透明／牛皮；寬度', unit: '捲', stock: 10, minStock: 4, active: true },
    { id: 'item-36', categoryId: 'cat-3', name: '雙面膠帶', specHint: '一般／泡棉；寬度', unit: '捲', stock: 8, minStock: 4, active: true },
    { id: 'item-37', categoryId: 'cat-3', name: '紙膠帶／美紋膠帶', specHint: '寬度、顏色', unit: '捲', stock: 6, minStock: 3, active: true },
    { id: 'item-38', categoryId: 'cat-3', name: '口紅膠', specHint: '容量', unit: '支', stock: 10, minStock: 5, active: true },
    { id: 'item-39', categoryId: 'cat-3', name: '液體膠水／白膠', specHint: '容量', unit: '瓶', stock: 6, minStock: 3, active: true },
    { id: 'item-40', categoryId: 'cat-3', name: '粗橡皮筋／一般橡皮筋', specHint: '尺寸；考卷捆綁', unit: '包', stock: 8, minStock: 4, active: true },
    { id: 'item-41', categoryId: 'cat-3', name: '黏扣帶／無痕黏貼用品', specHint: '尺寸及用途', unit: '包', stock: 5, minStock: 2, active: true },
    { id: 'item-42', categoryId: 'cat-3', name: '裁紙機／碎紙機', specHint: '適用尺寸、處理張數', unit: '台', stock: 1, minStock: 1, active: true },

    // 四、紙品、印刷與教務考務類（11 項）
    { id: 'item-43', categoryId: 'cat-4', name: '影印紙（A4）', specHint: 'A4；70／80 gsm', unit: '包', stock: 15, minStock: 10, active: true },
    { id: 'item-44', categoryId: 'cat-4', name: '影印紙（A3）', specHint: 'A3；70／80 gsm', unit: '包', stock: 5, minStock: 3, active: true },
    { id: 'item-45', categoryId: 'cat-4', name: '色紙／彩色影印紙', specHint: 'A4／A3；顏色', unit: '包', stock: 6, minStock: 3, active: true },
    { id: 'item-46', categoryId: 'cat-4', name: '厚紙／卡紙／書面紙', specHint: '尺寸、磅數、顏色', unit: '包', stock: 4, minStock: 2, active: true },
    { id: 'item-47', categoryId: 'cat-4', name: '牛皮紙袋／試卷袋', specHint: 'A4／B4／A3', unit: '個', stock: 40, minStock: 20, active: true },
    { id: 'item-48', categoryId: 'cat-4', name: '護貝膠膜', specHint: 'A4／A3；厚度', unit: '包', stock: 4, minStock: 2, active: true },
    { id: 'item-49', categoryId: 'cat-4', name: '碳粉匣', specHint: '印表機／事務機廠牌及型號', unit: '個', stock: 2, minStock: 2, active: true },
    { id: 'item-50', categoryId: 'cat-4', name: '墨水匣／補充墨水', specHint: '廠牌型號、色號', unit: '個', stock: 3, minStock: 2, active: true },
    { id: 'item-51', categoryId: 'cat-4', name: '印台／印泥', specHint: '紅／藍', unit: '個', stock: 4, minStock: 2, active: true },
    { id: 'item-52', categoryId: 'cat-4', name: '商用計算機', specHint: '位數及功能', unit: '台', stock: 3, minStock: 1, active: true },
    { id: 'item-53', categoryId: 'cat-4', name: '白板磁鐵／磁條', specHint: '大小、顏色', unit: '包', stock: 5, minStock: 2, active: true },

    // 五、資訊周邊與設備耗材類（13 項）
    { id: 'item-54', categoryId: 'cat-5', name: '延長線', specHint: '獨立開關、過載保護；長度及孔數', unit: '條', stock: 3, minStock: 2, active: true },
    { id: 'item-55', categoryId: 'cat-5', name: '電源線／電源轉接器', specHint: '接頭、電壓、功率', unit: '條/個', stock: 2, minStock: 1, active: true },
    { id: 'item-56', categoryId: 'cat-5', name: 'HDMI／VGA／DP 影像線', specHint: '接頭、長度', unit: '條', stock: 4, minStock: 2, active: true },
    { id: 'item-57', categoryId: 'cat-5', name: 'USB 傳輸線／延長線', specHint: 'USB-A／USB-C；長度', unit: '條', stock: 4, minStock: 2, active: true },
    { id: 'item-58', categoryId: 'cat-5', name: 'USB 集線器（Hub）', specHint: '介面、孔數、供電', unit: '個', stock: 2, minStock: 1, active: true },
    { id: 'item-59', categoryId: 'cat-5', name: 'USB-C 擴充基座', specHint: '影像、網路、供電介面', unit: '個', stock: 1, minStock: 1, active: true },
    { id: 'item-60', categoryId: 'cat-5', name: 'USB 隨身碟', specHint: '32／64／128 GB', unit: '個', stock: 5, minStock: 2, active: true },
    { id: 'item-61', categoryId: 'cat-5', name: '記憶卡／讀卡機', specHint: 'SD／microSD；容量或介面', unit: '個', stock: 2, minStock: 1, active: true },
    { id: 'item-62', categoryId: 'cat-5', name: '有線／無線滑鼠', specHint: '介面、款式', unit: '個', stock: 3, minStock: 2, active: true },
    { id: 'item-63', categoryId: 'cat-5', name: '有線／無線鍵盤', specHint: '介面、款式', unit: '個', stock: 2, minStock: 1, active: true },
    { id: 'item-64', categoryId: 'cat-5', name: '滑鼠墊', specHint: '尺寸', unit: '個', stock: 4, minStock: 2, active: true },
    { id: 'item-65', categoryId: 'cat-5', name: '充電線', specHint: 'USB-C／Lightning；長度', unit: '條', stock: 4, minStock: 2, active: true },
    { id: 'item-66', categoryId: 'cat-5', name: '充電頭／充電器', specHint: '介面、功率及相容設備', unit: '個', stock: 2, minStock: 1, active: true },

    // 六、辦公、教室與教學設備類（4 項）
    { id: 'item-67', categoryId: 'cat-6', name: '耳機／耳麥', specHint: 'USB／3.5 mm；有線／無線', unit: '個', stock: 2, minStock: 1, active: true },
    { id: 'item-68', categoryId: 'cat-6', name: '網路攝影機', specHint: '視訊會議／研習使用', unit: '台', stock: 2, minStock: 1, active: true },
    { id: 'item-69', categoryId: 'cat-6', name: '網路交換器／無線基地台', specHint: '埠數、速率、規格', unit: '台', stock: 1, minStock: 1, active: true },
    { id: 'item-70', categoryId: 'cat-6', name: '教室／考場時鐘', specHint: '尺寸、電源方式', unit: '個', stock: 2, minStock: 1, active: true },
  ];
})(window);
