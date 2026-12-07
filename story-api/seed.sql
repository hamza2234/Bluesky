-- بيانات بذرية مستقلة (تُنفَّذ على story-db فقط). أمثلة توافقات هواتف وصيانة.
DELETE FROM story_compat;
INSERT INTO story_compat (title, subtitle, keywords) VALUES
('شاشة آيفون 13', 'شاشة OLED أصلية — آيفون 13 / 13 Pro', 'شاشة ايفون iphone 13 oled screen display'),
('شاشة آيفون 14', 'شاشة OLED — آيفون 14 / 14 Plus', 'شاشة ايفون iphone 14 oled screen display'),
('شاشة سامسونج S23', 'شاشة AMOLED — جالاكسي S23', 'شاشة سامسونج galaxy s23 amoled screen display'),
('شاشة شاومي 13', 'شاشة AMOLED — شاومي 13', 'شاشة شاومي xiaomi 13 amoled screen display'),
('بطارية آيفون 12', 'بطارية بديلة عالية السعة — آيفون 12', 'بطارية ايفون iphone 12 battery'),
('بطارية سامسونج A54', 'بطارية أصلية — جالاكسي A54', 'بطارية سامسونج galaxy a54 battery'),
('منفذ شحن آيفون 13', 'منفذ Lightning + كابل مرن — آيفون 13', 'منفذ شحن ايفون iphone 13 charging port flex'),
('منفذ شحن تايب سي — شاومي', 'منفذ USB-C — شاومي ريدمي', 'منفذ شحن usb-c type-c xiaomi redmi charging port'),
('كاميرا خلفية آيفون 13', 'كاميرا خلفية أصلية — آيفون 13', 'كاميرا ايفون iphone 13 rear camera'),
('كاميرا أمامية سامسونج S22', 'كاميرا أمامية — جالاكسي S22', 'كاميرا سامسونج galaxy s22 front camera'),
('لوحة أم آيفون 11', 'لوحة أم (Motherboard) — آيفون 11', 'لوحة ام ايفون iphone 11 motherboard logic board'),
('مكبر صوت آيفون 12', 'مكبر صوت سفلي — آيفون 12', 'مكبر صوت سماعة ايفون iphone 12 loudspeaker speaker');
