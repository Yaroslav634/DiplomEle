// mobile-forms.js

document.addEventListener("DOMContentLoaded", () => {
  initMobileFormEnhancements();
});

function initMobileFormEnhancements() {
  // Добавляем кнопки очистки для всех полей ввода
  document.querySelectorAll('input[type="text"], input[type="email"], input[type="tel"], input[type="number"], input[type="search"]').forEach(input => {
    // Атрибуты для мобильных
    input.setAttribute('autocomplete', 'on');
    input.setAttribute('autocorrect', 'off');
    input.setAttribute('autocapitalize', 'off');
    
    // Кнопка очистки
    const wrapper = document.createElement('div');
    wrapper.style.cssText = 'position: relative; display: flex; align-items: center;';
    input.parentNode.insertBefore(wrapper, input);
    wrapper.appendChild(input);
    
    const clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.innerHTML = '<i class="fas fa-times-circle"></i>';
    clearBtn.style.cssText = `
      position: absolute;
      right: 10px;
      top: 50%;
      transform: translateY(-50%);
      background: none;
      border: none;
      color: var(--text-muted);
      cursor: pointer;
      padding: 4px;
      display: none;
      font-size: 0.9rem;
      z-index: 2;
    `;
    
    clearBtn.addEventListener('click', () => {
      input.value = '';
      input.focus();
      clearBtn.style.display = 'none';
      input.dispatchEvent(new Event('input'));
    });
    
    wrapper.appendChild(clearBtn);
    
    input.addEventListener('input', () => {
      clearBtn.style.display = input.value ? 'flex' : 'none';
    });
  });
  
  // Автоматический фокус на первом поле в модальных окнах
  document.querySelectorAll('.modal').forEach(modal => {
    const observer = new MutationObserver((mutations) => {
      mutations.forEach(mutation => {
        if (mutation.target.style.display === 'flex') {
          const firstInput = modal.querySelector('input, select, textarea');
          if (firstInput) {
            setTimeout(() => firstInput.focus(), 300);
          }
        }
      });
    });
    
    observer.observe(modal, { attributes: true, attributeFilter: ['style'] });
  });
  
  // Валидация email
  document.querySelectorAll('input[type="email"]').forEach(input => {
    input.addEventListener('blur', function() {
      if (this.value && !isValidEmail(this.value)) {
        this.style.borderColor = 'var(--danger-color)';
        showFieldError(this, 'Некорректный email');
      } else {
        this.style.borderColor = '';
        hideFieldError(this);
      }
    });
    
    input.addEventListener('input', function() {
      if (isValidEmail(this.value) || !this.value) {
        this.style.borderColor = '';
        hideFieldError(this);
      }
    });
  });
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function showFieldError(input, message) {
  // Удаляем старую ошибку
  hideFieldError(input);
  
  const error = document.createElement('div');
  error.className = 'field-error';
  error.style.cssText = 'color: var(--danger-color); font-size: 0.75rem; margin-top: 4px;';
  error.textContent = message;
  input.parentNode.parentNode.appendChild(error);
}

function hideFieldError(input) {
  const error = input.parentNode.parentNode.querySelector('.field-error');
  if (error) error.remove();
}