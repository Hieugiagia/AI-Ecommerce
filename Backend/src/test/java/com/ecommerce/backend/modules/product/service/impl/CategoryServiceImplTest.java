package com.ecommerce.backend.modules.product.service.impl;

import com.ecommerce.backend.common.constant.ErrorCode;
import com.ecommerce.backend.common.exception.AppException;
import com.ecommerce.backend.modules.product.dto.CategoryRequest;
import com.ecommerce.backend.modules.product.entity.Category;
import com.ecommerce.backend.modules.product.repository.CategoryRepository;
import com.ecommerce.backend.modules.product.repository.ProductRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class CategoryServiceImplTest {

    @Mock
    private CategoryRepository categoryRepository;
    @Mock
    private ProductRepository productRepository;

    private CategoryServiceImpl service;

    @BeforeEach
    void setUp() {
        service = new CategoryServiceImpl(categoryRepository, productRepository);
    }

    @Test
    void createCategory_slugifiesVietnameseNameAndRejectsDuplicates() {
        CategoryRequest req = new CategoryRequest();
        req.setName("Điện thoại & Phụ kiện");

        when(categoryRepository.existsBySlug("dien-thoai-phu-kien")).thenReturn(false);
        when(categoryRepository.saveAndFlush(any(Category.class))).thenAnswer(inv -> {
            Category c = inv.getArgument(0);
            c.setId(5L);
            return c;
        });

        Category created = service.createCategory(req);
        assertEquals("dien-thoai-phu-kien", created.getSlug());
        assertEquals("Điện thoại & Phụ kiện", created.getName());
        assertTrue(created.getIsActive());

        when(categoryRepository.existsBySlug("dien-thoai-phu-kien")).thenReturn(true);
        AppException dup = assertThrows(AppException.class, () -> service.createCategory(req));
        assertEquals(ErrorCode.CATEGORY_SLUG_EXISTED, dup.getErrorCode());
    }

    @Test
    void updateCategory_updatesFieldsAndChecksDuplicateSlug() {
        Category existing = Category.builder().id(2L).name("Laptop").slug("laptop").isActive(true).build();
        when(categoryRepository.findById(2L)).thenReturn(Optional.of(existing));
        when(categoryRepository.existsBySlugAndIdNot("may-tinh-xach-tay", 2L)).thenReturn(false);
        when(categoryRepository.saveAndFlush(any(Category.class))).thenAnswer(inv -> inv.getArgument(0));

        CategoryRequest req = new CategoryRequest();
        req.setName("Máy tính xách tay");
        req.setSlug("may-tinh-xach-tay");
        req.setIsActive(false);

        Category updated = service.updateCategory(2L, req);
        assertEquals("Máy tính xách tay", updated.getName());
        assertEquals("may-tinh-xach-tay", updated.getSlug());
        assertFalse(updated.getIsActive());
    }

    @Test
    void deleteCategory_blocksWhenProductsExistAndDeletesWhenEmpty() {
        Category existing = Category.builder().id(3L).name("Phụ kiện").slug("phu-kien").isActive(true).build();
        when(categoryRepository.findById(3L)).thenReturn(Optional.of(existing));
        when(productRepository.existsByCategoryId(3L)).thenReturn(true);

        AppException blocked = assertThrows(AppException.class, () -> service.deleteCategory(3L));
        assertEquals(ErrorCode.CATEGORY_HAS_PRODUCTS, blocked.getErrorCode());
        verify(categoryRepository, never()).delete(any());

        when(productRepository.existsByCategoryId(3L)).thenReturn(false);
        service.deleteCategory(3L);
        verify(categoryRepository).delete(existing);
        verify(categoryRepository).flush();
    }
}
