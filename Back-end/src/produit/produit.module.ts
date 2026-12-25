import { DocumentaryController } from './documentary.controller';
import { DocumentaryService } from './documentary.service';
import { Module } from '@nestjs/common';
import { ProduitService } from './produit.service';
import { ProduitController } from './produit.controller';
import { PhotoSearchService } from './photo-search.service';
import { EquivalenceModule } from '../equivalence/equivalence.module';
import { ProductPricingController } from './product-pricing.controller';
import { ProductPricingService } from './product-pricing.service';

@Module({
  imports: [EquivalenceModule],
  controllers: [ProduitController, ProductPricingController, DocumentaryController],
  providers: [ProduitService, PhotoSearchService, ProductPricingService, DocumentaryService],
  exports: [ProduitService],
})
export class ProduitModule {}
