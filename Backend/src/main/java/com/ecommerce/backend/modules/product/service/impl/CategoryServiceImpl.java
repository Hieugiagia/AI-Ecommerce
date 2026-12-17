package com.ecommerce.backend.modules.product.service.impl;

import com.ecommerce.backend.common.constant.ErrorCode;
import com.ecommerce.backend.common.exception.AppException;
import com.ecommerce.backend.modules.product.dto.CategoryRequest;
import com.ecommerce.backend.modules.product.entity.Category;
import com.ecommerce.backend.modules.product.repository.CategoryRepository;
import com.ecommerce.backend.modules.product.repository.ProductRepository;
import com.ecommerce.backend.modules.product.service.CategoryService;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.text.Normalizer;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class CategoryServiceImpl implements CategoryService {

    private static final Pattern SLUG_PATTERN = Pattern.compile("[a-z0-9]+(-[a-z0-9]+)*");

    private final CategoryRepository categoryRepository;
    private final ProductRepository productRepository;

    @Override
    public List<Category> getAllCategories() {
        return categoryRepository.findAll(Sort.by(Sort.Direction.ASC, "id"));
    }

    @Override
    @Transactional
    public Category createCategory(CategoryRequest request) {
        String name = normalizeName(request.getName());
        String slug = resolveSlug(request.getSlug(), name);

        if (categoryRepository.existsBySlug(slug)) {
            throw new AppException(ErrorCode.CATEGORY_SLUG_EXISTED);
        }

        Category category = Category.builder()
                .name(name)
                .slug(slug)
                .parentId(request.getParentId())
                .imageUrl(normalizeOptional(request.getImageUrl()))
                .isActive(request.getIsActive() != null ? request.getIsActive() : true)
                .build();

        return categoryRepository.saveAndFlush(category);
    }

    @Override
    @Transactional
    public Category updateCategory(Long id, CategoryRequest request) {
        Category category = findCategory(id);
        String name = normalizeName(request.getName());
        String slug = request.getSlug() == null || request.getSlug().isBlank()
                ? category.getSlug()
                : resolveSlug(request.getSlug(), name);

        if (categoryRepository.existsBySlugAndIdNot(slug, id)) {
            throw new AppException(ErrorCode.CATEGORY_SLUG_EXISTED);
        }

        category.setName(name);
        category.setSlug(slug);
        if (request.getParentId() != null && !request.getParentId().equals(id)) {
            category.setParentId(request.getParentId());
        }
        if (request.getImageUrl() != null) {
            category.setImageUrl(normalizeOptional(request.getImageUrl()));
        }
        if (request.getIsActive() != null) {
            category.setIsActive(request.getIsActive());
        }

        return categoryRepository.saveAndFlush(category);
    }

    @Override
    @Transactional
    public Category updateCategoryActive(Long id, boolean active) {
        Category category = findCategory(id);
        category.setIsActive(active);
        return categoryRepository.saveAndFlush(category);
    }

    @Override
    @Transactional
    public void deleteCategory(Long id) {
        Category category = findCategory(id);
        if (productRepository.existsByCategoryId(id)) {
            throw new AppException(ErrorCode.CATEGORY_HAS_PRODUCTS);
        }
        categoryRepository.delete(category);
        categoryRepository.flush();
    }

    private Category findCategory(Long id) {
        return categoryRepository.findById(id)
                .orElseThrow(() -> new AppException(ErrorCode.CATEGORY_NOT_FOUND));
    }

    private String normalizeName(String raw) {
        if (raw == null || raw.isBlank()) {
            throw new AppException(ErrorCode.CATEGORY_INVALID);
        }
        return raw.trim();
    }

    private String resolveSlug(String rawSlug, String fallbackName) {
        String source = (rawSlug != null && !rawSlug.isBlank()) ? rawSlug.trim() : fallbackName;
        String slug = slugify(source);
        if (slug.isEmpty() || slug.length() > 120 || !SLUG_PATTERN.matcher(slug).matches()) {
            throw new AppException(ErrorCode.CATEGORY_INVALID);
        }
        return slug;
    }

    private String slugify(String value) {
        return Normalizer.normalize(value, Normalizer.Form.NFD)
                .replaceAll("\\p{M}+", "")
                .replace('đ', 'd')
                .replace('Đ', 'D')
                .toLowerCase(Locale.ROOT)
                .replaceAll("[^a-z0-9]+", "-")
                .replaceAll("^-+|-+$", "");
    }

    private String normalizeOptional(String value) {
        if (value == null) return null;
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
