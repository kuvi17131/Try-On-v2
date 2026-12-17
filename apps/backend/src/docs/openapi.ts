import { WIDGET_VERSION } from '../shared/constants.js';

export function buildOpenApiSpec(serverUrl = 'http://localhost:5000'): Record<string, unknown> {
  return {
    openapi: '3.0.3',
    info: {
      title: 'AI Virtual Try-On Plugin API',
      version: WIDGET_VERSION,
      description:
        'Platform-neutral Virtual Try-On API for e-commerce storefronts (Magento 2, headless, custom) powered by Photoroom v2/edit.',
    },
    servers: [{ url: serverUrl }],
    components: {
      securitySchemes: {
        StorePublicKey: {
          type: 'apiKey',
          in: 'header',
          name: 'x-store-key',
          description: 'Public store key for storefront/widget routes (paired with Origin check).',
        },
        IntegrationSecret: {
          type: 'apiKey',
          in: 'header',
          name: 'x-integration-secret',
          description: 'Server-only secret for catalogue sync (/api/v1/integration/*).',
        },
        AdminCookie: {
          type: 'apiKey',
          in: 'cookie',
          name: 'tryon_admin',
        },
      },
    },
    paths: {
      '/api/health': {
        get: {
          summary: 'Liveness probe',
          responses: { '200': { description: 'Service is alive' } },
        },
      },
      '/api/ready': {
        get: {
          summary: 'Readiness probe (PostgreSQL & local storage)',
          responses: {
            '200': { description: 'Database and storage are ready' },
            '503': { description: 'Dependency not ready' },
          },
        },
      },
      '/api/v1/widget/config': {
        get: {
          summary: 'Check try-on eligibility and allowed sections for a SKU',
          security: [{ StorePublicKey: [] }],
          parameters: [
            { name: 'sku', in: 'query', required: true, schema: { type: 'string' } },
          ],
          responses: {
            '200': { description: 'Widget eligibility config' },
            '401': { description: 'Invalid store key' },
            '403': { description: 'Origin not allowed' },
          },
        },
      },
      '/api/v1/products/{id}': {
        get: {
          summary: 'Get active product by UUID or SKU',
          security: [{ StorePublicKey: [] }],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: {
            '200': { description: 'Product details' },
            '404': { description: 'Product not found' },
          },
        },
      },
      '/api/v1/products/{id}/size-recommendation': {
        post: {
          summary: 'Calculate deterministic size recommendation (in-memory only)',
          security: [{ StorePublicKey: [] }],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '200': { description: 'Size recommendation result' } },
        },
      },
      '/api/v1/tryon/upload': {
        post: {
          summary: 'Upload shopper person photo with section & consent',
          security: [{ StorePublicKey: [] }],
          requestBody: {
            required: true,
            content: {
              'multipart/form-data': {
                schema: {
                  type: 'object',
                  required: ['photo', 'consent', 'section'],
                  properties: {
                    photo: { type: 'string', format: 'binary' },
                    consent: { type: 'string', enum: ['true'] },
                    section: { type: 'string', enum: ['MENSWEAR', 'WOMENSWEAR', 'BOYS', 'GIRLS'] },
                    guardianConfirmed: { type: 'string', enum: ['true', 'false'] },
                  },
                },
              },
            },
          },
          responses: {
            '201': { description: 'Uploaded photo metadata' },
            '400': { description: 'Validation error (consent, section, guardian, or image)' },
          },
        },
      },
      '/api/v1/tryon/generate': {
        post: {
          summary: 'Start virtual try-on generation (strict { productId, uploadId })',
          security: [{ StorePublicKey: [] }],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['productId', 'uploadId'],
                  additionalProperties: false,
                  properties: {
                    productId: { type: 'string', format: 'uuid' },
                    uploadId: { type: 'string', format: 'uuid' },
                  },
                },
              },
            },
          },
          responses: {
            '202': { description: 'Try-on job queued' },
            '422': { description: 'AUDIENCE_MISMATCH or PRODUCT_AUDIENCE_NOT_SET' },
            '429': { description: 'QUOTA_EXHAUSTED' },
          },
        },
      },
      '/api/v1/tryon/{jobId}': {
        get: {
          summary: 'Poll try-on job status and signed result URL',
          security: [{ StorePublicKey: [] }],
          parameters: [{ name: 'jobId', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
          responses: { '200': { description: 'Try-on job state' } },
        },
      },
      '/api/v1/tryon/{jobId}/photo': {
        delete: {
          summary: 'Delete uploaded shopper photo and generated try-on result',
          security: [{ StorePublicKey: [] }],
          parameters: [{ name: 'jobId', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
          responses: { '204': { description: 'Deleted' } },
        },
      },
      '/api/v1/integration/products/{sku}': {
        put: {
          summary: 'Upsert a product by SKU (server-to-server)',
          security: [{ IntegrationSecret: [] }],
          parameters: [{ name: 'sku', in: 'path', required: true, schema: { type: 'string' } }],
          responses: {
            '200': { description: 'Updated existing product' },
            '201': { description: 'Created new product' },
            '401': { description: 'Invalid integration secret' },
          },
        },
        patch: {
          summary: 'Activate or deactivate a product by SKU',
          security: [{ IntegrationSecret: [] }],
          parameters: [{ name: 'sku', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '200': { description: 'Product active state updated' } },
        },
        delete: {
          summary: 'Soft-deactivate a product by SKU',
          security: [{ IntegrationSecret: [] }],
          parameters: [{ name: 'sku', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '200': { description: 'Product deactivated' } },
        },
      },
      '/api/v1/integration/products/batch': {
        post: {
          summary: 'Batch upsert up to 100 products by SKU',
          security: [{ IntegrationSecret: [] }],
          responses: { '200': { description: 'Per-item sync results' } },
        },
      },
    },
  };
}
