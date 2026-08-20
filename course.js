const mysqlLessons = [
  {
    id:'types-and-null',no:'01',module:'模块一 · 数据建模',duration:'40 MIN',title:'数据类型、NULL 与业务边界',summary:'不是“能存进去”就够了；类型决定范围、排序、存储和可表达的业务状态。',
    objectives:['为金额、时间和枚举选择合适类型','区分 NULL、空字符串和默认值','用约束阻止非法数据进入'],
    theory:[{title:'类型是数据契约',body:'金额优先使用 DECIMAL，而不是会产生二进制舍入误差的 FLOAT；时间点与本地日期含义不同；VARCHAR 长度应来自业务约束。类型选择会影响索引大小、比较语义和未来迁移成本。'},{title:'NULL 表示未知或不适用',body:'NULL 不等于 0 或空字符串，比较要使用 IS NULL。若字段在业务上必须存在，应使用 NOT NULL；若确实存在“未知”状态，就要在查询、唯一约束和聚合中明确处理。'}],
    code:`CREATE TABLE products (\n  id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,\n  sku VARCHAR(64) NOT NULL,\n  price DECIMAL(12,2) NOT NULL CHECK (price >= 0),\n  status ENUM('draft','active','archived') NOT NULL DEFAULT 'draft',\n  published_at DATETIME(3) NULL,\n  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),\n  UNIQUE KEY uk_products_sku (sku)\n);`,
    lab:{goal:'为商品表建立可解释的数据字典并验证非法输入。',steps:['列出每个字段的业务含义和允许状态','创建表并插入合法商品','尝试插入负价格、NULL sku 和重复 sku','记录 MySQL 返回的约束错误'],expected:'合法数据写入；三类非法数据分别被 CHECK、NOT NULL 和 UNIQUE 阻止。'},
    pitfalls:['用 VARCHAR 存所有数据','金额使用 FLOAT','把未知时间写成 1970-01-01'],quiz:{question:'需要精确保存两位小数金额时应优先选择？',options:['DECIMAL(12,2)','FLOAT','VARCHAR(20)'],answer:0,explanation:'DECIMAL 按十进制定点保存，适合需要精确计算和比较的金额。'},acceptance:['提交建表 SQL 和数据字典','展示三种约束失败结果']
  },
  {
    id:'keys-and-relations',no:'02',module:'模块一 · 数据建模',duration:'50 MIN',title:'主键、外键与关系建模',summary:'把一对一、一对多和多对多映射为可维护、可约束的表结构。',
    objectives:['选择稳定主键','为外键建立正确索引','用中间表表达多对多'],
    theory:[{title:'主键用于身份，不承载易变业务含义',body:'自增 BIGINT 简单稳定，UUID 适合分布式生成但会影响聚簇索引局部性。业务编号可以 UNIQUE，但若它可能变化，就不应作为所有子表的物理关联键。'},{title:'外键是数据库级一致性选择',body:'外键可阻止孤儿记录并描述删除策略，但也会增加写入与迁移约束。即使团队不使用物理外键，也必须通过索引、事务和应用校验维护同样的关系契约。'}],
    code:`CREATE TABLE orders (\n  id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,\n  user_id BIGINT UNSIGNED NOT NULL,\n  order_no VARCHAR(32) NOT NULL UNIQUE,\n  total DECIMAL(12,2) NOT NULL,\n  CONSTRAINT fk_orders_user FOREIGN KEY (user_id) REFERENCES users(id),\n  KEY idx_orders_user_created (user_id, created_at)\n);\n\nCREATE TABLE product_tags (\n  product_id BIGINT UNSIGNED NOT NULL,\n  tag_id BIGINT UNSIGNED NOT NULL,\n  PRIMARY KEY (product_id, tag_id),\n  KEY idx_product_tags_tag (tag_id)\n);`,
    lab:{goal:'建模用户、订单、商品、标签四张表。',steps:['画 ER 图并标出基数','创建主键、唯一键和关系键','插入一名用户及两张订单','尝试删除仍有订单的用户','从 tag 反查商品并观察索引'],expected:'关系方向清晰；孤儿记录被阻止；多对多能从两侧高效查询。'},
    pitfalls:['使用可变手机号作为主键','只建联合主键却忘记反向查询索引','使用 ON DELETE CASCADE 但没有评估删除范围'],quiz:{question:'中间表主键为 (product_id, tag_id)，若经常从 tag 查商品还需要什么？',options:['(tag_id, product_id) 索引','再建一个自增列即可','不需要任何索引'],answer:0,explanation:'联合主键只能高效支持以 product_id 开头的查找，反向查找需要 tag_id 前导索引。'},acceptance:['提交 ER 图和 DDL','能解释每个删除策略的业务后果']
  },
  {
    id:'normalization',no:'03',module:'模块一 · 数据建模',duration:'45 MIN',title:'范式、冗余与变更成本',summary:'用依赖关系消除更新异常，再基于真实读写压力有意识地反范式。',
    objectives:['识别重复组和传递依赖','理解更新、插入、删除异常','为冗余字段定义同步机制'],
    theory:[{title:'范式解决一致性问题',body:'一张订单表若重复保存用户姓名和地址，用户改名后历史数据如何处理必须明确。拆表不是为了形式优雅，而是让每个事实只有一个权威来源，减少同时更新多行的风险。'},{title:'反范式必须有证据和所有者',body:'订单快照、统计汇总和搜索宽表都是合理冗余，但需要说明为何不能实时 JOIN、何时写入、如何补偿和怎样校验。没有同步策略的冗余只是未来不一致。'}],
    code:`-- 权威用户资料\nusers(id, name, default_address_id)\naddresses(id, user_id, province, city, detail)\n\n-- 下单时保存不可变快照，而不是“重复缓存”\norders(id, user_id, receiver_name, receiver_address, created_at)\n\n-- 校验汇总表\nSELECT user_id, SUM(total) FROM orders GROUP BY user_id;`,
    lab:{goal:'重构一张包含重复商品列和用户列的订单宽表。',steps:['标出字段之间的函数依赖','拆分 users、orders、order_items、products','说明订单地址为何保留快照','写一条检查冗余汇总是否一致的 SQL'],expected:'核心事实只有一个权威来源；必要快照具有明确时点；能自动发现冗余漂移。'},
    pitfalls:['机械追求所有表都到第三范式','把订单历史地址改成用户最新地址','冗余后没有校验任务'],quiz:{question:'订单收货地址快照保留在订单中最主要是为了？',options:['保持下单时的历史事实','避免使用 VARCHAR','让表看起来更宽'],answer:0,explanation:'订单需要保留下单时承诺的地址，即使用户以后修改默认地址也不应改变历史订单。'},acceptance:['提交重构前后 ER 图','写清一个合理冗余字段的同步或快照语义']
  },
  {
    id:'select-order',no:'04',module:'模块二 · 查询思维',duration:'50 MIN',title:'SELECT 的逻辑执行顺序',summary:'从 FROM 开始理解结果集，而不是按 SQL 的书写顺序猜测。',
    objectives:['写出 SELECT 逻辑顺序','解释 WHERE 为何不能使用别名','区分 WHERE 与 HAVING'],
    theory:[{title:'书写顺序不是逻辑顺序',body:'常用逻辑顺序是 FROM/JOIN → WHERE → GROUP BY → HAVING → SELECT → DISTINCT → ORDER BY → LIMIT。理解顺序可以解释别名作用域、聚合过滤和分页行为。'},{title:'先定义行集，再定义列',body:'FROM 和 JOIN 建立候选行，WHERE 过滤行，GROUP BY 折叠为组，HAVING 过滤组，SELECT 最后计算输出表达式。优化器可能改变物理执行方式，但必须保持相同语义。'}],
    code:`SELECT u.id, u.name, SUM(o.total) AS revenue\nFROM users u\nJOIN orders o ON o.user_id = u.id\nWHERE o.created_at >= '2026-08-01'\nGROUP BY u.id, u.name\nHAVING SUM(o.total) >= 1000\nORDER BY revenue DESC\nLIMIT 20;`,
    lab:{goal:'为一个月度高价值用户查询标注每一步中间结果。',steps:['准备 5 名用户和 10 张订单','先只运行 FROM/JOIN','逐步加入 WHERE、GROUP BY、HAVING','记录每一步行数和列含义'],expected:'能展示原始连接行如何变成分组结果，并说明 revenue 别名只在后期可用。'},
    pitfalls:['在 WHERE 使用聚合函数','依赖非标准 GROUP BY 宽松行为','没有稳定 ORDER BY 就使用 LIMIT 分页'],quiz:{question:'用于过滤 SUM(total) > 1000 的正确子句是？',options:['HAVING','WHERE','LIMIT'],answer:0,explanation:'SUM 在分组后产生，应使用 HAVING 过滤分组结果。'},acceptance:['画出查询逻辑流水线','逐步 SQL 的行数变化可复现']
  },
  {
    id:'join-semantics',no:'05',module:'模块二 · 查询思维',duration:'55 MIN',title:'JOIN、基数与重复行',summary:'先理解关系基数，再写 JOIN；避免“结果对了但行数爆炸”。',
    objectives:['区分 INNER 与 LEFT JOIN','预测一对多连接行数','识别 WHERE 让 LEFT JOIN 退化'],
    theory:[{title:'JOIN 是行的组合',body:'一名用户有三张订单，连接后就出现三行用户信息。再连接订单明细会进一步展开。很多重复不是数据库错误，而是查询粒度与目标不一致。先声明“结果一行代表什么”。'},{title:'过滤位置改变外连接语义',body:'LEFT JOIN 后在 WHERE 中要求右表字段满足条件，会排除右表为 NULL 的行，效果接近 INNER JOIN。若要保留左表全部记录，右表条件通常放在 ON 中。'}],
    code:`-- 保留没有已支付订单的用户\nSELECT u.id, COUNT(o.id) paid_orders\nFROM users u\nLEFT JOIN orders o\n  ON o.user_id = u.id\n AND o.status = 'paid'\nGROUP BY u.id;\n\n-- 仅判断存在时，EXISTS 往往更贴合语义\nSELECT * FROM users u\nWHERE EXISTS (SELECT 1 FROM orders o WHERE o.user_id = u.id);`,
    lab:{goal:'修复一条统计用户数却被订单明细放大的查询。',steps:['写三表 JOIN 并观察 COUNT(*)','明确结果粒度是用户还是订单','改用 COUNT(DISTINCT u.id) 并分析代价','再使用 EXISTS 改写存在性判断'],expected:'能解释原查询为何重复，并选择与业务问题一致的 JOIN 或 EXISTS。'},
    pitfalls:['用 DISTINCT 掩盖错误 JOIN','在 WHERE 过滤 LEFT JOIN 右表','连接字段类型或字符集不一致'],quiz:{question:'需要保留所有用户，只关联已支付订单，status 条件应优先放在哪里？',options:['LEFT JOIN 的 ON 中','WHERE 中','ORDER BY 中'],answer:0,explanation:'放在 ON 中只限制右表匹配，不会删除没有已支付订单的左表用户。'},acceptance:['提交错误和修复后的行数对比','能说清最终结果的一行代表什么']
  },
  {
    id:'aggregation-window',no:'06',module:'模块二 · 查询思维',duration:'60 MIN',title:'聚合、窗口函数与 Top N',summary:'在不丢失明细行的情况下计算排名、累计值和分组指标。',
    objectives:['区分 GROUP BY 与窗口函数','使用 ROW_NUMBER 做组内 Top N','处理并列排名和稳定排序'],
    theory:[{title:'聚合会改变粒度',body:'GROUP BY 把多行压缩成一行；窗口函数在计算分组指标时保留每条明细。因此“每个用户最近三笔订单”适合 ROW_NUMBER，而不是只做 MAX(created_at) 后再回表猜测。'},{title:'排序必须稳定',body:'若 created_at 相同，需要再按唯一 id 排序，否则分页和排名可能在多次执行间变化。ROW_NUMBER、RANK、DENSE_RANK 对并列的处理不同，要按产品语义选择。'}],
    code:`WITH ranked AS (\n  SELECT o.*,\n    ROW_NUMBER() OVER (\n      PARTITION BY user_id\n      ORDER BY created_at DESC, id DESC\n    ) AS rn,\n    SUM(total) OVER (\n      PARTITION BY user_id\n      ORDER BY created_at, id\n    ) AS running_total\n  FROM orders o\n)\nSELECT * FROM ranked WHERE rn <= 3;`,
    lab:{goal:'查询每个用户最近三笔订单及累计消费。',steps:['准备时间相同的订单测试数据','用 ROW_NUMBER 标记组内顺序','加入累计 SUM 窗口','比较 RANK 与 DENSE_RANK 的并列结果'],expected:'每个用户最多三行；相同时间仍按 id 稳定排序；累计值可验证。'},
    pitfalls:['窗口结果直接写在同层 WHERE','排序没有唯一兜底列','用 GROUP BY 后又选择未聚合明细字段'],quiz:{question:'既要保留订单明细，又要得到用户累计消费，应使用？',options:['窗口 SUM','只用 GROUP BY','DELETE JOIN'],answer:0,explanation:'窗口聚合可以计算分区累计值，同时保留每条订单明细。'},acceptance:['提交 Top 3 查询和测试数据','说明三种排名函数的差异']
  },
  {
    id:'btree-cardinality',no:'07',module:'模块三 · 索引优化',duration:'55 MIN',title:'B+Tree、选择性与访问成本',summary:'理解索引为何快、何时不快，以及“走索引”为什么不等于查询优秀。',
    objectives:['解释 B+Tree 查找和范围扫描','计算字段选择性','识别低选择性索引的限制'],
    theory:[{title:'索引减少需要访问的数据页',body:'B+Tree 通过有序层级快速定位叶子范围。二级索引叶子保存主键，查询非覆盖列时还要回到聚簇索引取整行，这就是回表。命中记录太多时，随机回表可能比顺序全表扫描更贵。'},{title:'选择性决定过滤能力',body:'性别、布尔状态等字段唯一值少，单列索引经常过滤能力有限；但把它与时间、租户等条件组成联合索引，仍可能匹配真实查询。是否建索引应基于查询和数据分布。'}],
    code:`SELECT\n  COUNT(DISTINCT status) / COUNT(*) AS status_selectivity,\n  COUNT(DISTINCT email) / COUNT(*) AS email_selectivity\nFROM users;\n\n-- 覆盖查询避免回表\nCREATE INDEX idx_orders_user_created_total\nON orders(user_id, created_at, total);`,
    lab:{goal:'比较 status 与 email 的选择性及执行计划。',steps:['生成 10 万行不同分布数据','计算两个字段选择性','分别创建单列索引并 EXPLAIN ANALYZE','对比扫描行数、回表和实际耗时'],expected:'email 索引通常定位少量行；status 可能返回大量记录，优化器可能选择全表扫描。'},
    pitfalls:['给每个 WHERE 字段都建单列索引','看到 key 非空就认为快','忽略回表次数和数据分布'],quiz:{question:'二级索引查询非覆盖列时通常还需要什么？',options:['根据主键回表','重新建立数据库','删除聚簇索引'],answer:0,explanation:'InnoDB 二级索引叶子包含主键，需要用主键到聚簇索引获取其他列。'},acceptance:['提交两种数据分布的执行计划','能解释优化器放弃索引的一个合理场景']
  },
  {
    id:'composite-index',no:'08',module:'模块三 · 索引优化',duration:'65 MIN',title:'联合索引与最左前缀',summary:'从查询谓词、排序和返回列共同设计索引，而不是堆叠多个单列索引。',
    objectives:['根据等值、范围和排序设计列顺序','理解范围条件后的限制','识别覆盖索引与索引下推'],
    theory:[{title:'列顺序来自查询模式',body:'常见思路是先放高频等值条件，再放范围或排序列，并考虑覆盖返回列。但选择性、复用范围和写入成本也要权衡，没有一条机械公式适合所有查询。'},{title:'一个索引同时服务过滤和排序',body:'WHERE tenant_id=? AND status=? ORDER BY created_at DESC LIMIT 20 可由 (tenant_id,status,created_at) 连续定位和有序读取，避免 filesort。若跳过前导列，索引通常不能以同样方式快速定位。'}],
    code:`CREATE INDEX idx_orders_tenant_status_created\nON orders(tenant_id, status, created_at DESC);\n\nEXPLAIN ANALYZE\nSELECT id, total, created_at\nFROM orders\nWHERE tenant_id = 42 AND status = 'paid'\n  AND created_at >= '2026-08-01'\nORDER BY created_at DESC\nLIMIT 20;`,
    lab:{goal:'为订单列表的三种查询设计最少索引集合。',steps:['列出每条查询的等值、范围、排序和返回列','先创建三个单列索引并执行','改成一个联合索引后重测','比较 possible_keys、key、rows 和排序步骤'],expected:'核心列表查询使用联合索引完成过滤和排序；索引数量减少且写入成本可解释。'},
    pitfalls:['联合索引列顺序完全按选择性排序','为每种排列都建索引','忽略 ORDER BY 方向和 LIMIT'],quiz:{question:'索引 (tenant_id,status,created_at) 最难直接高效支持哪条查询？',options:['只按 created_at 查询','tenant_id + status 查询','tenant_id + status + created_at 范围'],answer:0,explanation:'跳过前导 tenant_id/status 时无法用该索引快速定位 created_at 范围。'},acceptance:['提交查询模式与索引设计表','用 EXPLAIN ANALYZE 证明排序或扫描成本下降']
  },
  {
    id:'explain-analyze',no:'09',module:'模块三 · 索引优化',duration:'70 MIN',title:'读懂 EXPLAIN ANALYZE',summary:'从估算行数、实际行数、访问方式和耗时找到真正瓶颈。',
    objectives:['阅读 type/key/rows/Extra','比较估算与实际行数','用实际执行树定位最昂贵节点'],
    theory:[{title:'执行计划是优化器的假设',body:'EXPLAIN 展示预计访问方式和行数；ANALYZE 会真正执行并给出实际行数、循环次数和时间。估算严重偏差可能来自统计信息过期、数据倾斜或相关列关系。'},{title:'先看数据量，再看操作',body:'一个 filesort 不一定慢，对 20 行排序几乎无成本；range 也不一定快，扫描几百万行仍然昂贵。优先找到“实际处理行数 × 循环次数”最大的节点。'}],
    code:`EXPLAIN FORMAT=TREE\nSELECT ...;\n\nEXPLAIN ANALYZE\nSELECT ...;\n\nANALYZE TABLE orders;\nSHOW INDEX FROM orders;`,
    lab:{goal:'优化一条用户订单统计查询，并保存前后计划。',steps:['执行 EXPLAIN ANALYZE 保存基线','标出估算与实际偏差最大的节点','更新统计或设计索引','再次执行并比较实际时间和行数','确认结果集完全一致'],expected:'优化报告包含 SQL、数据规模、前后计划、耗时、扫描行数和结果正确性证据。'},
    pitfalls:['只看 type 是否为 ALL','在生产直接对重查询运行 ANALYZE','优化后没验证结果语义'],quiz:{question:'计划估算 10 行，实际返回 100 万行，首先说明什么？',options:['基数估算严重偏差','查询一定没有索引','数据库连接失败'],answer:0,explanation:'估算与实际差距巨大，可能导致优化器选择不合适的连接顺序或访问方式。'},acceptance:['提交一份前后对比优化报告','能指出执行树最昂贵节点及证据']
  },
  {
    id:'transactions-isolation',no:'10',module:'模块四 · 事务并发',duration:'60 MIN',title:'事务、隔离级别与业务不变量',summary:'从“哪些结果不允许出现”出发选择事务边界，而不是背四个名词。',
    objectives:['定义原子业务操作','复现不可重复读','理解隔离级别与性能取舍'],
    theory:[{title:'事务保护业务不变量',body:'转账不是两条 UPDATE 的简单组合，而是余额守恒、不能为负和流水完整等不变量。事务边界应覆盖必须共同成功或失败的操作，同时尽量短，避免把远程调用和用户等待放进事务。'},{title:'隔离解决并发可见性',body:'READ COMMITTED 每条语句读取新的已提交快照；InnoDB 默认 REPEATABLE READ 在同一事务内提供一致性读取，并通过 MVCC 和必要的锁处理并发。更高隔离不自动等于更正确，业务写冲突仍需锁或条件更新。'}],
    code:`START TRANSACTION;\nSELECT balance FROM accounts WHERE id = 1 FOR UPDATE;\nUPDATE accounts SET balance = balance - 100\nWHERE id = 1 AND balance >= 100;\nUPDATE accounts SET balance = balance + 100 WHERE id = 2;\nINSERT INTO transfers(from_id,to_id,amount) VALUES(1,2,100);\nCOMMIT;`,
    lab:{goal:'使用两个会话复现并解决余额并发扣减问题。',steps:['两个会话同时读取同一余额','分别执行普通读改写，观察丢失更新风险','改用 FOR UPDATE 串行化同一账户','再尝试条件 UPDATE 并检查 affected rows'],expected:'同一账户扣减不会产生负数或覆盖；失败请求可根据 affected rows 明确返回。'},
    pitfalls:['事务中调用慢速第三方 API','只读后在应用计算再无条件 UPDATE','异常路径忘记 ROLLBACK'],quiz:{question:'SELECT ... FOR UPDATE 的主要作用是？',options:['锁定读取到的记录以协调后续写入','让查询自动使用缓存','跳过事务'],answer:0,explanation:'锁定读会对相关记录加锁，其他冲突写需要等待或失败。'},acceptance:['提交双会话复现脚本','证明余额不变量在并发下成立']
  },
  {
    id:'mvcc-locks',no:'11',module:'模块四 · 事务并发',duration:'65 MIN',title:'MVCC、行锁与间隙锁',summary:'知道普通一致性读为何不阻塞，也知道哪些 SQL 会锁住比想象更多的范围。',
    objectives:['区分快照读与锁定读','观察 record/gap/next-key lock','让更新条件命中合适索引'],
    theory:[{title:'MVCC 服务于一致性读',body:'InnoDB 通过 undo 版本和 Read View 让普通 SELECT 读取历史可见版本，因此读写经常不互相阻塞。SELECT FOR UPDATE、UPDATE、DELETE 属于当前读，需要读取最新记录并加锁。'},{title:'锁范围受访问路径影响',body:'更新条件没有合适索引时，数据库可能扫描并锁住更多记录。REPEATABLE READ 下范围查找还可能使用 next-key lock 防止幻行。排查阻塞必须同时看 SQL、索引和事务隔离级别。'}],
    code:`-- 会话 A\nSTART TRANSACTION;\nSELECT * FROM orders\nWHERE user_id = 7 AND created_at >= '2026-08-01'\nFOR UPDATE;\n\n-- 查看等待与持有锁\nSELECT * FROM performance_schema.data_locks;\nSELECT * FROM performance_schema.data_lock_waits;`,
    lab:{goal:'比较有无联合索引时范围更新的锁影响。',steps:['在无索引条件下开启事务执行范围 UPDATE','从第二会话更新不相关用户记录','查询 data_locks 与等待关系','创建 (user_id,created_at) 后重复实验'],expected:'合适索引缩小扫描和锁定范围；能从 performance_schema 找到阻塞者。'},
    pitfalls:['认为 InnoDB 永远只锁一行','长事务一直保持快照和锁','排障时直接 kill 而不保存 SQL 和事务证据'],quiz:{question:'普通 SELECT 在 InnoDB 中通常属于？',options:['一致性快照读','必然排他锁定读','DDL'],answer:0,explanation:'普通 SELECT 通常通过 MVCC 读取一致性快照，不主动加排他行锁。'},acceptance:['提交锁等待截图或查询结果','能解释索引如何改变锁范围']
  },
  {
    id:'slow-query-capstone',no:'12',module:'模块四 · 事务并发',duration:'100 MIN',title:'慢查询与死锁综合实战',summary:'从监控发现问题，使用慢日志、执行计划和锁图完成一次可复现优化。',
    objectives:['开启并读取慢查询证据','画出死锁等待环','完成优化、回归和上线检查'],
    theory:[{title:'优化是闭环，不是加索引动作',body:'先定义慢的业务影响和数据规模，再获得 SQL、参数、频率、执行计划与锁等待证据。修改后既要比较性能，也要验证结果、写入成本和其他查询是否退化。'},{title:'死锁需要统一访问顺序',body:'两个事务以相反顺序锁定 A、B 就可能形成环。数据库会回滚其中一个事务；应用必须能安全重试。根治手段通常是统一锁顺序、缩短事务、补充索引，而不是无限提高超时。'}],
    code:`SET GLOBAL slow_query_log = ON;\nSET GLOBAL long_query_time = 0.2;\nSHOW ENGINE INNODB STATUS\G\n\n-- 线上变更前\nEXPLAIN ANALYZE SELECT ...;\n-- 变更后做结果集校验、p95 对比和写入压测\n\n-- 应用对 1213 deadlock 做有上限的退避重试`,
    lab:{goal:'完成“订单报表慢 + 库存扣减死锁”的综合排障。',steps:['构造百万级订单数据和慢报表','从慢日志获取真实 SQL 与耗时','用 EXPLAIN ANALYZE 优化索引或查询结构','用两个会话按相反顺序锁库存复现死锁','统一锁顺序并实现最多 3 次退避重试','记录优化前后 p50/p95、扫描行数和写入成本'],expected:'报表 p95 明显下降且结果一致；死锁可复现、可解释，修复后压力测试不再形成相同等待环。'},
    pitfalls:['只用开发小数据判断性能','加索引后不评估写入和磁盘','把 lock wait timeout 当死锁修复'],quiz:{question:'两个事务以相反顺序锁定两行导致等待环，首选长期修复是？',options:['统一资源访问顺序并缩短事务','无限增大超时','关闭事务'],answer:0,explanation:'统一锁顺序可消除相同资源集合形成环的条件，同时短事务降低冲突窗口。'},acceptance:['提交完整优化报告和死锁图','保留可重复的数据生成与压测脚本','给出上线、监控和回滚清单']
  }
];

(() => {
  const storageKey='mysql-course-progress-v1';
  const completed=new Set(JSON.parse(localStorage.getItem(storageKey)||'[]'));
  const catalog=document.querySelector('#courseCatalog');
  const view=document.querySelector('#lessonView');
  const escapeHtml=(value='')=>value.replace(/[&<>"]/g,(char)=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[char]);
  function progress(){const count=completed.size;const percent=Math.round(count/mysqlLessons.length*100);document.querySelector('#courseDone').textContent=`${count} / ${mysqlLessons.length}`;document.querySelector('#courseProgress').style.width=`${percent}%`;document.querySelector('#progressText').textContent=`${percent}%`;document.querySelector('#progressBar').style.width=`${percent}%`}
  function persist(){localStorage.setItem(storageKey,JSON.stringify([...completed]));renderCatalog();progress()}
  function renderCatalog(){catalog.innerHTML=mysqlLessons.map((lesson)=>`<article class="course-card ${completed.has(lesson.id)?'is-complete':''}"><div class="course-card-meta"><span>${lesson.no}</span><small>${lesson.duration}</small></div><p>${lesson.module}</p><h3>${lesson.title}</h3><div>${lesson.summary}</div><ul>${lesson.objectives.slice(0,2).map((item)=>`<li>${item}</li>`).join('')}</ul><a href="#lesson/${lesson.id}">${completed.has(lesson.id)?'复习课程':'开始学习'} <b>→</b></a></article>`).join('')}
  function renderLesson(lesson){const index=mysqlLessons.indexOf(lesson);const previous=mysqlLessons[index-1];const next=mysqlLessons[index+1];view.innerHTML=`<div class="lesson-shell"><header class="lesson-header"><a href="#course">← 返回课程目录</a><span>${lesson.module} / LESSON ${lesson.no}</span><small>${lesson.duration}</small></header><main class="lesson-content"><div class="lesson-hero"><p>${lesson.module}</p><h1>${lesson.title}</h1><div>${lesson.summary}</div></div><section class="lesson-block objectives"><span>LEARNING OBJECTIVES</span><h2>学完你应该能够</h2><ul>${lesson.objectives.map((item)=>`<li>${item}</li>`).join('')}</ul></section>${lesson.theory.map((section,sectionIndex)=>`<section class="lesson-block"><span>0${sectionIndex+1} / CONCEPT</span><h2>${section.title}</h2><p>${section.body}</p></section>`).join('')}<section class="lesson-block code-block"><span>SQL / EVIDENCE</span><h2>运行 SQL，保存证据</h2><pre><code>${escapeHtml(lesson.code)}</code></pre><button data-copy>COPY SQL</button></section><section class="lesson-block lab-block"><span>HANDS-ON LAB</span><h2>${lesson.lab.goal}</h2><ol>${lesson.lab.steps.map((step)=>`<li>${step}</li>`).join('')}</ol><div class="expected"><b>预期结果</b><p>${lesson.lab.expected}</p></div></section><section class="lesson-block split-block"><div><span>COMMON MISTAKES</span><h2>常见错误</h2><ul>${lesson.pitfalls.map((item)=>`<li>${item}</li>`).join('')}</ul></div><div><span>DEFINITION OF DONE</span><h2>完成标准</h2><ul>${lesson.acceptance.map((item)=>`<li>${item}</li>`).join('')}</ul></div></section><section class="lesson-block quiz-block"><span>SELF CHECK</span><h2>${lesson.quiz.question}</h2><div class="lesson-options">${lesson.quiz.options.map((option,optionIndex)=>`<button data-answer="${optionIndex}"><i>${String.fromCharCode(65+optionIndex)}</i>${option}</button>`).join('')}</div><p data-feedback>选择一个答案，系统会解释原因。</p></section><section class="lesson-finish"><div><span>LESSON ${lesson.no}</span><h2>${completed.has(lesson.id)?'这一课已完成':'完成实验后，记录你的证据'}</h2></div><button data-complete>${completed.has(lesson.id)?'✓ 已完成，点击取消':'标记本课完成'}</button></section><nav class="lesson-pager">${previous?`<a href="#lesson/${previous.id}">← ${previous.no} ${previous.title}</a>`:'<span></span>'}${next?`<a href="#lesson/${next.id}">${next.no} ${next.title} →</a>`:'<a href="#course">返回课程目录 →</a>'}</nav></main></div>`;view.classList.add('is-open');view.setAttribute('aria-hidden','false');document.body.classList.add('lesson-open');view.scrollTop=0;view.querySelector('[data-copy]').addEventListener('click',async(event)=>{await navigator.clipboard.writeText(lesson.code);event.currentTarget.textContent='COPIED'});view.querySelectorAll('[data-answer]').forEach((button)=>button.addEventListener('click',()=>{const selected=Number(button.dataset.answer);view.querySelectorAll('[data-answer]').forEach((item)=>item.classList.remove('correct','wrong'));button.classList.add(selected===lesson.quiz.answer?'correct':'wrong');view.querySelector('[data-feedback]').textContent=selected===lesson.quiz.answer?`回答正确。${lesson.quiz.explanation}`:`还不对。${lesson.quiz.explanation}`}));view.querySelector('[data-complete]').addEventListener('click',()=>{completed.has(lesson.id)?completed.delete(lesson.id):completed.add(lesson.id);persist();renderLesson(lesson)})}
  function route(){const match=window.location.hash.match(/^#lesson\/(.+)$/);const lesson=match?mysqlLessons.find((item)=>item.id===match[1]):null;if(lesson)renderLesson(lesson);else{view.classList.remove('is-open');view.setAttribute('aria-hidden','true');document.body.classList.remove('lesson-open')}}
  document.querySelector('#resetProgress').addEventListener('click',()=>{completed.clear();localStorage.removeItem(storageKey);persist()});window.addEventListener('hashchange',route);renderCatalog();progress();route();
})();
