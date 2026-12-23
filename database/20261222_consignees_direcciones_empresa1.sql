-- Direcciones suministradas y confirmadas para la empresa 1.
SET XACT_ABORT ON;
BEGIN TRAN;

DECLARE @datos TABLE (
  ConsCod smallint PRIMARY KEY, AliasAnterior varchar(30) NULL, AliasNuevo varchar(30) NOT NULL,
  RazonSocial nvarchar(100) NOT NULL, DireccionCompleta nvarchar(500) NOT NULL,
  DireccionDte nvarchar(70) NOT NULL, Comuna nvarchar(20) NOT NULL, Pais smallint NOT NULL
);

INSERT @datos VALUES
(69, 'Guangzhou Yuexiu Food Supply C', 'Guangzhou Yuexiu Food Supply C',
 N'Guangzhou Yuexiu Food Supply Chain Co., Ltd.',
 N'ROOM 150129, BLOCK A1, NO.1 CHUANGZHI 3RD STREET, NO.1 & NO.3 QINGHUI MIDDLE ROAD, NANSHA DISTRICT, GUANGZHOU CITY, GUANGDONG PROVINCE P.R. CHINA',
 N'RM 150129 BLK A1, NO1 CHUANGZHI 3RD ST, NO1/3 QINGHUI MIDDLE RD', N'Nansha District',336),
(70, 'SHENZHEN WEI CHENG LI DE TRADE', 'SHENZHEN WEI CHENG LI DE TRADE',
 N'SHENZHEN WEI CHENG LI DE TRADE CO., LTD',
 N'Yueyun Building 1017, 1001 Wenjin South Road, Wenjin Community, Nanhu Street, Luohu District Shenzhen',
 N'YUEYUN BLDG 1017, 1001 WENJIN SOUTH RD, WENJIN, NANHU, LUOHU', N'Luohu District',336),
(32, 'SHANGHAI OHENG IMPORT & EXPORT', 'SHENZHEN OHENG IMPORT & EXPORT',
 N'SHENZHEN OHENG IMPORT & EXPORT CO., LTD.',
 N'6D, Block E, SanXiangHaiShang Office Building, No.2277, South KeYuan Rd., Nanshan District, Shenzhen, CHINA, 518066',
 N'6D BLK E, SANXIANGHAISHANG BLDG, 2277 SOUTH KEYUAN RD, SHENZHEN', N'Nanshan District',336),
(71, NULL, 'SHENZHEN CHANGHONG LOGISTICS',
 N'Shenzhen Changhong Logistics Co., Ltd',
 N'Room 21D-22D, Nanyuan Fengye Building, Nanshan Avenue Of NO.1088, Dengliang Community, Nanshan Street, Nanshan District, Shenzhen City, Guangdong Province.',
 N'RM 21D-22D, NANYUAN FENGYE BLDG, 1088 NANSHAN AVE, SHENZHEN', N'Nanshan District',336),
(72, NULL, 'HUI FENG (HONG KONG) IMP&EXP',
 N'HUI FENG (HONG KONG) IMPORT AND EXPORT TRADE CO., LIMITED',
 N'Room A4, 7/F, Block 01, Huafeng Industrial Centre, 33-39, Kwai Fung Street, Kwai Chung Kwai Tsing District Hongkong',
 N'RM A4, 7/F BLK 01, HUAFENG IND CTR, 33-39 KWAI FUNG ST, KWAI CHUNG', N'Kwai Tsing District',342);

IF EXISTS (
  SELECT 1 FROM @datos D LEFT JOIN dbo.CONSIG C WITH (UPDLOCK,HOLDLOCK) ON C.EmpCod=1 AND C.ConsCod=D.ConsCod
  WHERE (C.ConsCod IS NULL AND D.AliasAnterior IS NOT NULL)
    OR (C.ConsCod IS NOT NULL AND C.ConsNom<>D.AliasNuevo AND (D.AliasAnterior IS NULL OR C.ConsNom<>D.AliasAnterior))
)
  THROW 51211, 'Los códigos o nombres del maestro no coinciden con los confirmados por el usuario.', 1;

IF EXISTS (SELECT 1 FROM @datos D JOIN dbo.CONSIG C WITH (UPDLOCK,HOLDLOCK)
  ON C.EmpCod=1 AND C.ConsCod<>D.ConsCod AND (C.ConsNom=D.AliasNuevo OR C.ConsRazonSocial=D.RazonSocial))
  THROW 51212, 'Ya existe un consignatario con ese nombre en otro código.', 1;

INSERT dbo.CONSIG (EmpCod,ConsCod,ConsRut,ConsDV,ConsNom)
SELECT 1,D.ConsCod,55555555,'5',D.AliasNuevo
FROM @datos D
WHERE D.AliasAnterior IS NULL AND NOT EXISTS (
  SELECT 1 FROM dbo.CONSIG C WITH (UPDLOCK,HOLDLOCK) WHERE C.EmpCod=1 AND C.ConsCod=D.ConsCod
);

UPDATE C SET ConsNom=D.AliasNuevo,ConsRazonSocial=D.RazonSocial,ConsDireccionCompleta=D.DireccionCompleta,
  ConsDireccion=D.DireccionDte,ConsComuna=D.Comuna,ConsPaisRecep=D.Pais
FROM dbo.CONSIG C JOIN @datos D ON D.ConsCod=C.ConsCod
WHERE C.EmpCod=1;

COMMIT;

SELECT C.ConsCod,C.ConsRazonSocial,C.ConsDireccion,C.ConsComuna,C.ConsPaisRecep,LEN(C.ConsDireccion) LargoDte
FROM dbo.CONSIG C JOIN @datos D ON D.ConsCod=C.ConsCod WHERE C.EmpCod=1 ORDER BY C.ConsCod;
