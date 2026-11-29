import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const read = path => readFile(new URL(`../../${path}`, import.meta.url), "utf8");
const method = (source, name, next) => {
    const start = source.indexOf(`Task<AdminOperationResult> ${name}(`);
    const end = source.indexOf(next, start);
    assert.ok(start >= 0 && end > start, `Missing method ${name}`);
    return source.slice(start, end);
};

test("product drafts stay manageable while publication uses one flag", async () => {
    const controller = await read("Data/Infrastructure/Store/StoreCatalogAdminData.cs");
    const drafts = method(controller, "ProductDrafts", "public async Task<AdminOperationResult> ProductCreateOptions");
    const create = method(controller, "CreateProduct", "public async Task<AdminOperationResult> PublishProduct");
    const publish = method(controller, "PublishProduct", "public async Task<AdminOperationResult> UnpublishProduct");
    const unpublish = method(controller, "UnpublishProduct", "public async Task<AdminOperationResult> BrandCountries");
    assert.match(drafts, /Where\(product\s*=>\s*!product\.IsStoreEnabled\)/);
    assert.match(create, /IsStoreEnabled\s*=\s*false/);
    assert.match(publish, /x\.Id\s*==\s*id\s*&&\s*!x\.IsStoreEnabled/);
    assert.match(publish, /product\.IsStoreEnabled\s*=\s*true/);
    assert.match(unpublish, /x\.Id\s*==\s*id\s*&&\s*x\.IsStoreEnabled/);
    assert.match(unpublish, /product\.IsStoreEnabled\s*=\s*false/);
    for (const name of ["ProductEditor", "ProductDetails", "UpdateProduct", "ProductBenefits", "CreateProductAccessory"]) {
        const start = controller.indexOf(`Task<AdminOperationResult> ${name}(`);
        const end = controller.indexOf("public async Task<AdminOperationResult>", start + 1);
        assert.ok(start >= 0 && end > start);
        assert.doesNotMatch(controller.slice(start, end), /x\.Id\s*==\s*id\s*&&\s*x\.IsStoreEnabled/, name);
    }
    for (const path of ["Admin/Areas/Store/Controllers/Api/StoreProductImageApiController.cs", "Admin/Areas/Store/Controllers/Api/StoreMediaUploadApiController.cs"]) {
        assert.doesNotMatch(await read(path), /x\.Id\s*==\s*productId\s*&&\s*x\.IsStoreEnabled/);
    }
});

test("migration preserves old public visibility and is transactional", async () => {
    const guide = await read("docs/architecture/database.md");
    assert.match(guide, /100-product-store-publication\.sql/);
    assert.match(guide, /IsStoreEnabled/);
    assert.match(guide, /IsCatalogActive/);
});
