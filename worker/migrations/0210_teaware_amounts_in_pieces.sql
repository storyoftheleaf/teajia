-- The 75 public teaware pieces get their piece count.
--
-- Teaware is counted in whole pieces (quantity_units), tea in grams
-- (stock_grams). The first inventory sheet put teaware's amounts in the grams
-- column, so Stock read these pieces as unknown and confirming an order for
-- one stopped with insufficient_stock (worker/src/orderLifecycle.ts).
--
-- Adrian, 2026-12-25, on the question "Copy the saved amounts of your 75
-- teaware pieces into Stock, so orders for them can be confirmed?": yes.
--
-- What it touches: these 75 products (read off the public shop that day), and
-- only where the piece count is still empty and an amount was saved.
-- What it leaves alone: any piece counted since, stock_grams itself, prices,
-- stock_known_at, and stock_verified_at, so each still reads as not yet
-- counted. The stock ledger of the one read that day already
-- opened at this same balance.
UPDATE products
SET quantity_units = CAST(stock_grams AS INTEGER), updated_at = datetime('now')
WHERE account_id = 'acc_teajia_bali'
  AND type = 'Teaware'
  AND quantity_units IS NULL
  AND stock_grams > 0
  AND id IN (
    '01a58ece-e0e8-48db-b052-1fab3d24473d', '09a87867-22a9-48ee-9236-e4078a2b3dc0', '0b3e657d-89f5-4e34-90fa-1ab490281f83',
    '0cf2ff66-4703-4dcb-a9a8-3472f4174d7a', '10ce132e-667e-4220-9d0e-83118bb69514', '1199a052-6b82-4a6f-9880-8ef56d39b13f',
    '1252cc43-3a3b-4124-8443-0eef3ccf4de5', '1bd8c1a1-197b-44a3-8019-6ac9928d95c7', '1db98df3-69e2-4330-b86e-042769a67261',
    '1f573001-7624-43eb-8e92-1cd41386de28', '2b5dcefe-a45b-4fc8-9a9b-7f74f0d46313', '2dcef7a0-95a6-4f46-8d51-238f33e0b1ed',
    '30c7e5e7-8a1a-4151-815c-8fc55639998a', '34fbddbc-44af-4b9b-8a45-5f0e98acb47b', '37686079-4399-4f85-89d7-4045575f3553',
    '38bd6988-7293-4f5c-892d-0a6c691831c1', '3a26e77c-94d4-423d-a258-6df2e914a140', '3dd1cd3e-3632-447b-b3ed-162fe508f3a1',
    '57593103-8ee7-44e7-b464-e3d6754dd887', '618bb48e-681a-4f10-bc18-493a363c293e', '61b3921a-02b6-4b43-bc65-21195def600c',
    '63c973b9-ad30-45f1-b3e5-f3f889c3e0a1', '695fc730-dfd8-4930-92b3-e285c20a5f49', '6ae862bc-8dee-4955-abfc-58fede7aa677',
    '6d0430c4-4b12-4253-96a6-fda8b63622f4', '6f81ff5b-b3a3-49de-b3c2-0e90203776ef', '74a12c3c-d09d-4426-8bb6-725455ff29bf',
    '78efeee8-7064-443b-adf9-83933f61191d', '81be8672-c912-4619-9711-12d84faee1ad', '82863034-6050-4bb2-a5cb-f1bc960606a7',
    '8390153e-a2e9-479b-91ed-10e92ecbe7bf', '85a1c2b2-2e54-4372-a89b-d3f4e42c496d', '8679dcef-e5cf-475e-b36e-257021b71b5e',
    '893873e2-5931-4d19-bdd1-37e21080e95d', '895965c1-6e19-4837-944a-222ee610bea3', '8e7a58da-1723-4d67-8a0b-4b8d1a1fc27e',
    '912dfe4e-9560-481f-b2cd-8d71e047f442', '99b3d56b-0b9d-464e-9a8e-f2688a759e3d', 'a574f5d0-85e2-4079-a25e-d8305409eff1',
    'a97f5b44-1dd6-4914-8055-502a6af95897', 'aad170ae-794c-4fa8-84f4-c9d3ffcb9fd2', 'af8615ca-1dae-4d30-85ad-86efdb72d8a0',
    'aff0e05e-ed16-482d-9e4b-67b7cc8d9d7f', 'b03a7a18-b13b-4e9a-a442-4f3c26261a0c', 'b089bc23-efe6-4518-bf64-313397fdd634',
    'bad51c04-0e3c-4b5a-9b7f-b856b23f1094', 'bd0ce869-f53f-4244-a2c6-d94dc14c823d', 'beda5d88-f827-4153-9feb-65b6e662f023',
    'c23c1b28-5ab6-4c2a-8458-cf56d7173bb9', 'c7b79e80-f49e-41a0-ab81-9d5bebd281c5', 'c97c6041-9db9-4aea-a76e-3413cd40e237',
    'ce8356c6-7a1c-4b9c-9f5d-4d439672bfad', 'd0de33ac-90e9-4caa-b6c9-a2caede23020', 'd28248ea-60c1-4a76-bd8f-ace42d83d002',
    'd3affc18-5b75-4808-80d3-4119b68c4eae', 'd83813d0-7551-4c75-88b1-70d0064dd643', 'd8f3a338-2b14-4f1c-9063-816bb47132d6',
    'da769856-b0db-4108-bf60-a102a236dffa', 'dc7e8942-066f-41aa-970b-53d07bc3a2f2', 'dd55054f-5cff-49ea-bde6-47838bade122',
    'e092c8b2-16c2-4cd1-90f5-3c3730e430e1', 'e175d701-ad04-424d-b672-4b1e64effe48', 'e2e8b0d4-3e22-4e41-a6f9-70df048f0727',
    'ea5b59ac-7e0c-43dc-8471-90e810507158', 'eaf4de66-d39f-4389-afdd-00d1a322fac4', 'edd2a3a7-7e80-4c78-a997-35c090568b74',
    'ee2bcbf1-4107-4f2d-9f51-d9347a515852', 'ef26dc01-5835-4c0b-bc98-8560f4e97a10', 'ef41ba21-18b8-4286-bb73-426a83fc24e1',
    'f0cad409-af3f-4619-8987-88f8ae0afc48', 'f3765e7a-af90-44ad-a798-69b2caaafe73', 'f6338b2c-4f0d-477b-acf7-976c0b5ae0eb',
    'f67255e9-1201-4abf-9d34-2b08a6f7cf4b', 'fb6c34b7-6f18-4bf2-8e06-60adb2686daa', 'ff83bd9a-8e47-4e75-84bb-4fc2c4897245'
  );
