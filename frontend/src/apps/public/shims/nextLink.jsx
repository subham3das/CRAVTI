import React from 'react';
import { Link as RouterLink } from 'react-router-dom';

const NextLinkShim = React.forwardRef(({ href = '/', children, ...rest }, ref) => {
  const target = typeof href === 'string' ? href : href?.pathname || '/';
  const isExternal = /^(https?:|mailto:|tel:)/i.test(target);

  if (isExternal) {
    return (
      <a ref={ref} href={target} {...rest}>
        {children}
      </a>
    );
  }

  return (
    <RouterLink ref={ref} to={target} {...rest}>
      {children}
    </RouterLink>
  );
});

NextLinkShim.displayName = 'NextLinkShim';
export default NextLinkShim;
