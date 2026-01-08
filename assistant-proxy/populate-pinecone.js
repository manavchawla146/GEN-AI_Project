import "dotenv/config";
import { pineconeIndex, getEmbedding } from "./ai-clients.js";
import { MOCK_DB } from "./mock-product-db.js";

const embedAndUpsert = async () => {
  console.log("Populating Pinecone index...");
  const products = MOCK_DB.products;

  for (const product of products) {
    const textToEmbed = `Product: ${product.name}. Description: ${product.description}. Category: ${product.category}.`;
    
    console.log(`Embedding text: "${textToEmbed}"`);

    const vector = await getEmbedding(textToEmbed);

    console.log(`Upserting vector for product ID: ${product.id}`);
    
    await pineconeIndex.upsert([
      {
        id: product.id,
        values: vector,
        metadata: {
          name: product.name,
          category: product.category,
          price: product.price
        }
      }
    ]);
  }
  
  console.log("Pinecone index populated successfully!");
};

embedAndUpsert().catch(console.error);